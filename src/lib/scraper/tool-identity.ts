/**
 * Guardrail (docs/improve/code-scrape-paths-debate.md): every outbound request
 * says what it really is. The headless render keeps Chromium's own UA
 * (including "HeadlessChrome") and the plain-fetch paths claim no browser at
 * all; both carry this tool token so a site can recognize and refuse us. A
 * 401/403/429/503 or challenge page is final - never retried with another
 * identity.
 */
export const TOOL_UA_TOKEN = 'GeoGenerator/1.0';

export const withToolIdentity = (userAgent: string): string =>
  `${userAgent} ${TOOL_UA_TOKEN}`;

/** For node-side fetches (no browser engine involved). */
export const TOOL_FETCH_USER_AGENT = `Mozilla/5.0 (compatible; ${TOOL_UA_TOKEN})`;
