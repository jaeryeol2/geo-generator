import { ExtractedProductData, GeoGrade, GeoScore } from '@/types/product';

/**
 * 1. Technical Data Sheet & Spec Depth (Max 25pts)
 */
const getTechnicalSpecScore = (
  data: ExtractedProductData,
  suggestions: string[],
): number => {
  if (!data.hasStructuredData) {
    suggestions.push(
      '구조화된 텍스트/규격 표가 없는 순수 비주얼 컷입니다. AI 인용을 위한 데이터시트 테이블을 추가하세요.',
    );
    return 0;
  }

  const blockItemCount = (data.blocks || []).reduce(
    (acc, b) => acc + (b.items?.length || 0),
    0,
  );
  const specCount = Math.max(data.specifications?.length || 0, blockItemCount);

  if (specCount >= 6) return 24;
  if (specCount >= 4) return 16;
  if (specCount >= 2) {
    suggestions.push(
      '공식 기술 규격(소재, 정격, 치수 등)이 4개 미만입니다. AI가 공식 스펙 인용 시 배제될 위험이 높습니다.',
    );
    return 9;
  }

  suggestions.push(
    '구체적인 기술 데이터시트(Data Sheet) 표를 4개 이상 구축하여 머신러닝 무손실 크롤링을 유도하세요.',
  );
  return 4;
};

/**
 * 2. Lab Verification & Quantitative Proof Score (Max 25pts)
 */
const EVIDENCE_KEYWORDS = [
  '임상',
  '시험',
  '인증',
  '특허',
  '공인',
  '성적서',
  '테스트',
  '입증',
  '연구원',
  'KTR',
  'FITI',
  'KC',
];
const MEASURE_UNITS = [
  '%',
  '％',
  'ml',
  'g',
  'kg',
  'cm',
  'mm',
  '시간',
  '일',
  'h',
  'w',
  'v',
];

const hasEvidence = (text?: string | null): boolean => {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  // kw.toLowerCase() matters: EVIDENCE_KEYWORDS has uppercase cert markers
  // (KTR/FITI/KC) that would never match an already-lowercased haystack.
  if (EVIDENCE_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()))) {
    return true;
  }
  for (const unit of MEASURE_UNITS) {
    const pos = lower.indexOf(unit);
    if (pos > 0) {
      const prevChar = lower[pos - 1];
      if (prevChar >= '0' && prevChar <= '9') {
        return true;
      }
    }
  }
  return false;
};

const getLabEvidenceScore = (
  data: ExtractedProductData,
  suggestions: string[],
): number => {
  if (!data.hasStructuredData) return 0;

  const allItems = (data.blocks || []).flatMap((b) => b.items || []);
  const verifiedCount = allItems.filter(
    (it) => hasEvidence(it.key) || hasEvidence(it.value),
  ).length;

  if (verifiedCount >= 3) return 23;
  if (verifiedCount >= 1) {
    suggestions.push(
      '공인 시험 기관 성적이나 정량적 임상 수치(%)를 3개 이상 제시하면 AI의 근거 인용 신뢰도가 대폭 상승합니다.',
    );
    return 12;
  }

  suggestions.push(
    '단순 광고 문구가 아닌 공인 기관 시험 결과, 정량 수치(%), 특허 번호 등 반박 불가능한 검증 팩트를 추가하세요. 증빙 부재 시 AI가 신뢰하지 않습니다.',
  );
  return 3;
};

/**
 * 3. Consumer Intent & Q&A Depth (Max 20pts)
 */
const getIntentQnaScore = (
  data: ExtractedProductData,
  suggestions: string[],
): number => {
  const faqCount = data.faqs?.length || 0;
  const hasQnaBlock = (data.blocks || []).some(
    (b) => b.title.includes('Q&A') || b.title.includes('문답'),
  );

  if (faqCount >= 3 && hasQnaBlock) return 19;
  if (faqCount >= 2 || hasQnaBlock) return 13;
  if (faqCount >= 1) return 8;

  suggestions.push(
    '소비자가 검색창에 질문할 만한 실사용 Q&A 문답을 2개 이상 추가하세요.',
  );
  return 4;
};

/**
 * 4. Comparative & Competitive Differentiator (Max 15pts)
 */
const getComparativeScore = (
  data: ExtractedProductData,
  suggestions: string[],
): number => {
  const hasCompBlock = (data.blocks || []).some(
    (b) => b.title.includes('비교') || b.title.includes('차별점'),
  );
  const tagCount = data.geoSearchTags?.length || 0;

  if (hasCompBlock && tagCount >= 3) return 14;
  if (hasCompBlock || tagCount >= 3) return 9;
  if (tagCount >= 1) return 5;

  suggestions.push(
    '타사 대비 차별점 또는 비브랜드 검색 인텐트 태그를 보강하세요.',
  );
  return 2;
};

/**
 * 5. Machine Readability & Schema.org JSON-LD (Max 15pts)
 */
const getMachineReadabilityScore = (
  data: ExtractedProductData,
  suggestions: string[],
): number => {
  let score = 0;

  if (
    data.jsonLd &&
    typeof data.jsonLd === 'object' &&
    Object.keys(data.jsonLd).length > 0
  ) {
    score += 9;
  } else {
    suggestions.push(
      'Schema.org Product 구조화 마크업이 누락되어 구글 및 AI 봇의 공식 엔티티 인덱싱이 지연될 수 있습니다.',
    );
  }

  const images = data.segmentedImages || [];
  const hasAltOnAll =
    images.length > 0 && images.every((img) => (img.alt?.length ?? 0) > 4);
  if (hasAltOnAll) {
    score += 5;
  } else {
    score += 2;
  }

  return score;
};

export const calculateGrade = (totalScore: number): GeoGrade => {
  if (totalScore >= 88) return 'S';
  if (totalScore >= 75) return 'A';
  if (totalScore >= 60) return 'B';
  if (totalScore >= 45) return 'C';
  return 'D';
};

/**
 * @pattern Evaluator Pattern / Strategy Pattern
 * @description Evaluates GEO score and readiness across 5 deterministic rubric tiers.
 */
export const calculateGeoScore = (data: ExtractedProductData): GeoScore => {
  // Mirrors the "pure visual asset" gate in lib/geo/generator.ts: with no
  // structured blocks and no real spec data, there is nothing citable, so
  // every sub-score must be 0 rather than letting fallback-content credit
  // (a default FAQ tier, a bare JSON-LD shell, etc.) produce a misleading
  // non-zero total for a product with no actual extracted content.
  if (!data.hasStructuredData && (data.blocks || []).length === 0) {
    return {
      totalScore: 0,
      grade: calculateGrade(0),
      breakdown: {
        technicalSpecScore: 0,
        verifiedBenchmarkScore: 0,
        intentQnaScore: 0,
        comparativeScore: 0,
        machineReadabilityScore: 0,
      },
      suggestions: [
        '구조화된 텍스트/규격 표가 없는 순수 비주얼 컷입니다. AI 인용을 위한 데이터시트 테이블을 추가하세요.',
      ],
    };
  }

  const suggestions: string[] = [];

  const technicalSpecScore = getTechnicalSpecScore(data, suggestions);
  const verifiedBenchmarkScore = getLabEvidenceScore(data, suggestions);
  const intentQnaScore = getIntentQnaScore(data, suggestions);
  const comparativeScore = getComparativeScore(data, suggestions);
  const machineReadabilityScore = getMachineReadabilityScore(data, suggestions);

  const rawScore =
    technicalSpecScore +
    verifiedBenchmarkScore +
    intentQnaScore +
    comparativeScore +
    machineReadabilityScore;
  const totalScore = Math.min(100, Math.max(0, rawScore));
  const grade = calculateGrade(totalScore);

  return {
    totalScore,
    grade,
    breakdown: {
      technicalSpecScore,
      verifiedBenchmarkScore,
      intentQnaScore,
      comparativeScore,
      machineReadabilityScore,
    },
    suggestions,
  };
};
