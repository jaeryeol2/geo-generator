import { lookup } from 'node:dns/promises';
import { isIPv4, isIPv6 } from 'node:net';

/**
 * @pattern Guard Clause
 * @description Blocks Server-Side Request Forgery (SSRF): rejects any user-supplied
 * URL that resolves to a non-public network destination (loopback, private LAN ranges,
 * link-local / cloud metadata addresses, etc.) before the scraper is allowed to fetch it
 * or hand it to the headless browser.
 */
export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

// CIDR ranges that must never be reachable through the scraper, even though they
// are syntactically valid IPv4 addresses (loopback, private LAN, link-local /
// cloud metadata, carrier-grade NAT, documentation/test ranges, multicast/reserved).
// These are the deny-list this SSRF guard exists to enforce, not credentials or
// live infrastructure addresses - hardcoding them here is intentional and safe.
const BLOCKED_IPV4_CIDRS: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8], // NOSONAR - intentional SSRF deny-list entry (RFC 1918 private range), not a live address
  ['100.64.0.0', 10], // NOSONAR - intentional SSRF deny-list entry (RFC 6598 carrier-grade NAT), not a live address
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // NOSONAR - intentional SSRF deny-list entry (link-local / cloud metadata range), not a live address
  ['172.16.0.0', 12], // NOSONAR - intentional SSRF deny-list entry (RFC 1918 private range), not a live address
  ['192.0.0.0', 24], // NOSONAR - intentional SSRF deny-list entry (IETF protocol assignments range), not a live address
  ['192.0.2.0', 24],
  ['192.168.0.0', 16], // NOSONAR - intentional SSRF deny-list entry (RFC 1918 private range), not a live address
  ['198.18.0.0', 15], // NOSONAR - intentional SSRF deny-list entry (benchmark testing range), not a live address
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // NOSONAR - intentional SSRF deny-list entry (multicast range), not a live address
  ['240.0.0.0', 4], // NOSONAR - intentional SSRF deny-list entry (reserved range), not a live address
];

const ipv4ToInt = (ip: string): number => {
  return (
    ip
      .split('.')
      .reduce((acc, octet) => (acc << 8) + (Number(octet) & 0xff), 0) >>> 0
  );
};

const isIpv4Blocked = (ip: string): boolean => {
  const ipInt = ipv4ToInt(ip);
  return BLOCKED_IPV4_CIDRS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (ipInt & mask) === (ipv4ToInt(base) & mask);
  });
};

const isIpv6Blocked = (ip: string): boolean => {
  const normalized = ip.toLowerCase();

  if (normalized === '::1' || normalized === '::') return true;
  if (
    normalized.startsWith('fe80:') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fec')
  ) {
    // link-local (fe80::/10)
    if (/^fe[89ab][0-9a-f]:/.test(normalized)) return true;
  }
  if (/^f[cd][0-9a-f]{2}:/.test(normalized)) return true; // unique local fc00::/7

  // IPv4-mapped IPv6 (::ffff:a.b.c.d) - re-check the embedded IPv4 address.
  // WHATWG URL parsing normalizes the embedded IPv4 part into two hex groups
  // (e.g. "::ffff:127.0.0.1" -> "::ffff:7f00:1"), so both forms must be
  // checked - matching only the dotted-quad form let a mapped loopback/
  // private address slip through as "not blocked" once it reached here via
  // a parsed URL's hostname.
  const mappedDotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
  if (mappedDotted) return isIpv4Blocked(mappedDotted[1]);

  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(
    normalized,
  );
  if (mappedHex) {
    const high = Number.parseInt(mappedHex[1], 16);
    const low = Number.parseInt(mappedHex[2], 16);
    const embeddedIpv4 = [
      (high >> 8) & 0xff,
      high & 0xff,
      (low >> 8) & 0xff,
      low & 0xff,
    ].join('.');
    return isIpv4Blocked(embeddedIpv4);
  }

  return false;
};

const isPrivateOrReservedIp = (ip: string): boolean => {
  if (isIPv4(ip)) return isIpv4Blocked(ip);
  if (isIPv6(ip)) return isIpv6Blocked(ip);
  return true; // Unrecognized address shape - fail closed
};

/**
 * Validates that a user-supplied URL is safe to fetch server-side: http(s) only,
 * and every DNS-resolved address for its hostname is a public, non-reserved IP.
 * Throws SsrfBlockedError otherwise. Must be called again for every redirect hop -
 * a URL that passes this check can still redirect to a blocked address.
 */
export const assertSafePublicUrl = async (rawUrl: string): Promise<URL> => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('유효하지 않은 URL 형식입니다.');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new SsrfBlockedError('http(s) 프로토콜의 URL만 허용됩니다.');
  }

  const hostname = parsed.hostname;
  if (!hostname || hostname === 'localhost') {
    throw new SsrfBlockedError(
      '내부/사설 네트워크 주소는 스크래핑할 수 없습니다.',
    );
  }

  // WHATWG URL.hostname keeps IPv6 literals bracketed (e.g. "[::1]"), but
  // node:net's isIPv6/isIPv4 only recognize the bare address - strip the
  // brackets before checking so IPv6 URLs actually take the IP-literal
  // fast path instead of silently falling through to a DNS lookup below.
  const bareHostname = hostname.startsWith('[')
    ? hostname.slice(1, -1)
    : hostname;

  if (isIPv4(bareHostname) || isIPv6(bareHostname)) {
    if (isPrivateOrReservedIp(bareHostname)) {
      throw new SsrfBlockedError(
        '내부/사설 네트워크 주소는 스크래핑할 수 없습니다.',
      );
    }
    return parsed;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new SsrfBlockedError('URL의 호스트를 확인할 수 없습니다.');
  }

  if (
    addresses.length === 0 ||
    addresses.some((a) => isPrivateOrReservedIp(a.address))
  ) {
    throw new SsrfBlockedError(
      '내부/사설 네트워크 주소로 확인되어 스크래핑이 차단되었습니다.',
    );
  }

  return parsed;
};
