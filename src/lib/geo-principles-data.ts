// Static reference content for the "GEO 원칙" modal.
// Synthesized from docs/geo-guide.md (5대 인용 소스) and
// .claude/rules/geo-seo-standards.md (3-Tier 소비자 검색 모델).

export type GeoCoverage = 'on-page' | 'draft-assist' | 'external';

export interface GeoCitationSource {
  id: string;
  rank: number;
  title: string;
  description: string;
  coverage: GeoCoverage;
  coverageNote: string;
}

export interface GeoSearchTier {
  id: string;
  label: string;
  description: string;
  relatedSourceIds: string[];
  coverage: GeoCoverage;
  coverageNote: string;
}

export const GEO_COVERAGE_LABEL: Record<GeoCoverage, string> = {
  'on-page': '이 프로젝트가 자동 생성',
  'draft-assist': '이 프로젝트가 초안 지원',
  external: '프로젝트 범위 밖 · 별도 액션 필요',
};

export const GEO_CITATION_SOURCES: GeoCitationSource[] = [
  {
    id: 'expert-review',
    rank: 1,
    title: '전문 리뷰 & 테크 블로그',
    description:
      '실사용 장단점, 경쟁 제품과의 비교 분석이 담긴 콘텐츠. GEO 업계에서 인용 비중이 가장 높다고 통상 꼽히는 소스.',
    coverage: 'draft-assist',
    coverageNote:
      '온페이지 구조화로는 만들 수 없는 소스. 이 프로젝트는 blog 채널용 시딩 문구 초안(외부 콘텐츠 예시)을 제공하지만, 실제 게시·확산은 셀러의 별도 활동이 필요.',
  },
  {
    id: 'listicle',
    rank: 2,
    title: 'Top N 리스티클 & 제품 디렉토리',
    description:
      '"가성비 Top 5" 등 여러 모델을 정리한 순위 목록. 반복 등장할수록 교차 검증 신뢰도 상승.',
    coverage: 'external',
    coverageNote:
      '이 프로젝트가 지원하는 초안 채널(블로그·커뮤니티·SNS)에 리스티클 유형은 포함되지 않음. PR·마케팅으로 별도 확보해야 함.',
  },
  {
    id: 'social-proof',
    rank: 3,
    title: '소셜 평판 & 커뮤니티',
    description:
      'Reddit, 커뮤니티 등에서의 정량적 실사용 후기. 구체적 수치가 담긴 증거일수록 인용 근거로 쓰임.',
    coverage: 'draft-assist',
    coverageNote:
      '이 프로젝트는 community/SNS 채널용 시딩 문구 초안을 제공하지만, 실제 게시·확산은 셀러의 별도 활동이 필요.',
  },
  {
    id: 'schema-data',
    rank: 4,
    title: '구조화된 스키마 데이터 (Schema.org)',
    description:
      'JSON-LD 형태의 Product, AggregateRating, Offers 등 정형 데이터. 파싱 오류 없이 추출 가능.',
    coverage: 'on-page',
    coverageNote:
      'Product/FAQPage 중심 JSON-LD 참조 블록을 이 프로젝트가 자동 생성.',
  },
  {
    id: 'benchmark-spec',
    rank: 5,
    title: '공인 벤치마크 & 데이터시트',
    description:
      '전자공시, 벤치마크 테스트, 특허, 공식 기술 명세서 등 수치 기반 객관적 증거.',
    coverage: 'on-page',
    coverageNote:
      '업로드된 이미지·URL·메모에서 추출한 실제 스펙을 시맨틱 <table>/<dl>로 이 프로젝트가 온페이지 구조화.',
  },
];

export interface GeoMultiSellerAxis {
  id: string;
  title: string;
  description: string;
  coverage: GeoCoverage;
  coverageNote: string;
}

export const GEO_MULTI_SELLER_AXES: GeoMultiSellerAxis[] = [
  {
    id: 'content-quality',
    title: '콘텐츠 품질/정확성',
    description:
      '구조화가 돼 있어도 팩트가 틀리거나 모호한 형용사·수치 없는 주장이면 인용 후보에서 감점됨.',
    coverage: 'on-page',
    coverageNote:
      '모호한 형용사 대신 실제 입력에 근거한 정량 수치만 추출하고, 근거 부족한 항목은 점수에 반영해 이 프로젝트가 자동 관리.',
  },
  {
    id: 'domain-trust',
    title: '도메인 신뢰도/최신성',
    description:
      '브랜드 공식몰, 최근 업데이트된 페이지일수록 가산점을 받음.',
    coverage: 'external',
    coverageNote:
      '온페이지 구조화 툴의 스코프 밖. 이 프로젝트는 "생성 시점 값을 박제하지 않는" 최신성 원칙(가격/재고/평점은 실제 서비스에서 라이브 DB로 렌더링)만 보장.',
  },
  {
    id: 'schema-completeness',
    title: 'Schema 완성도',
    description:
      'name/brand/gtin/mpn/sku/offers/price/availability/aggregateRating이 다 채워져야 "동일 상품을 파는 여러 페이지 중 이게 그 상품"임을 AI가 명확히 구분함.',
    coverage: 'on-page',
    coverageNote:
      'gtin/mpn/sku는 입력에 실제 존재할 때만 추출·반영(없는데 지어내면 오식별 유발이라 환각 금지 원칙 그대로 적용) — 이 프로젝트가 자동 지원.',
  },
];

export const GEO_SEARCH_TIERS: GeoSearchTier[] = [
  {
    id: 'tier1',
    label: 'Tier 1 · 완전 무지 상황 탐색',
    description:
      '브랜드·모델명을 모른 채 상황/고민 언어로만 검색. 예: "더워서 요리하기 귀찮은데 시원하게 한 끼 때울 거 없을까?"',
    relatedSourceIds: ['expert-review', 'listicle', 'social-proof'],
    coverage: 'draft-assist',
    coverageNote:
      '가장 외부 채널 의존도가 높은 티어. 온페이지 구조화는 AI가 페이지에 도달한 뒤 "이해"시키는 역할만 하며, 애초에 "찾아내게" 하지는 못함. 초안 지원 소스(1,3)만으로는 부족하고 리스티클(2)은 완전히 별도 확보가 필요.',
  },
  {
    id: 'tier2',
    label: 'Tier 2 · 광고 과장 의심 팩트체크',
    description:
      '광고 문구를 의심하며 제3자 시험 결과, 인증, 특허 등 객관적 근거를 찾는 검색. 예: "쿨링 의류 진짜 시원한지 시험 결과 있어?"',
    relatedSourceIds: ['schema-data', 'benchmark-spec'],
    coverage: 'on-page',
    coverageNote:
      '구조화 스키마와 벤치마크/데이터시트 모두 이 프로젝트가 온페이지에서 자동 커버.',
  },
  {
    id: 'tier3',
    label: 'Tier 3 · 실사용 환경 & 유지관리',
    description:
      '보관, 세탁, 1인분 조리 편의성 등 실제 사용 환경의 실용적 제약을 확인하는 검색.',
    relatedSourceIds: ['benchmark-spec'],
    coverage: 'on-page',
    coverageNote:
      '실측 수치(용량, 보관기간, 무게 등)를 specifications/highlights로 구조화해 이 프로젝트가 온페이지에서 커버.',
  },
];
