/**
 * One-line, per-marketplace ceiling on what the generated page can do for AI
 * search, from each site's robots.txt / bot blocking as measured on
 * 2026-10-23 (docs/improve/blocked-output-ux-debate.md, 주제 2). Unknown
 * domains (own stores etc.) get no notice.
 */
const CHANNEL_NOTICES: ReadonlyArray<{ hosts: string[]; message: string }> = [
  {
    hosts: ['smartstore.naver.com', 'brand.naver.com'],
    message:
      '스마트스토어는 ChatGPT·Perplexity·Claude 검색 봇의 접근을 막아 두어, 이 결과의 AI 검색 효과는 주로 Google 경로로 한정됩니다. 자사몰에도 함께 올리면 효과를 기대할 수 있습니다.',
  },
  {
    hosts: ['coupang.com', 'oliveyoung.co.kr', 'gmarket.co.kr', 'auction.co.kr'],
    message:
      '이 쇼핑몰은 자동 접근을 강하게 막아 AI 검색이 페이지를 직접 읽기 어려울 수 있습니다. 자사몰 등 다른 채널에도 함께 올리는 것을 권장합니다.',
  },
  {
    hosts: ['musinsa.com', '29cm.co.kr', 'kurly.com', '11st.co.kr'],
    message:
      '이 쇼핑몰은 AI 검색 봇의 접근을 허용합니다. 구조화된 상세 정보가 AI 답변의 근거로 읽힐 수 있는 채널입니다.',
  },
];

export const getChannelNotice = (pageUrl: string): string | null => {
  let host: string;
  try {
    host = new URL(pageUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  const match = CHANNEL_NOTICES.find(({ hosts }) =>
    hosts.some((h) => host === h || host.endsWith(`.${h}`)),
  );
  return match?.message ?? null;
};
