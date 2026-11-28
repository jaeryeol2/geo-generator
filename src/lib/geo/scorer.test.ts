import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GeoStructuredBlock } from '@/types/product';
import { calculateGeoScore, calculateGrade } from './scorer';
import { baseProduct } from './test-fixtures';

test('calculateGrade boundaries', () => {
  assert.equal(calculateGrade(100), 'S');
  assert.equal(calculateGrade(88), 'S');
  assert.equal(calculateGrade(87), 'A');
  assert.equal(calculateGrade(75), 'A');
  assert.equal(calculateGrade(74), 'B');
  assert.equal(calculateGrade(60), 'B');
  assert.equal(calculateGrade(59), 'C');
  assert.equal(calculateGrade(45), 'C');
  assert.equal(calculateGrade(44), 'D');
  assert.equal(calculateGrade(0), 'D');
});

test('a pure visual cut (no structured data, no blocks) scores zero across the board', () => {
  const result = calculateGeoScore(baseProduct());
  assert.equal(result.totalScore, 0);
  assert.equal(result.grade, 'D');
  assert.deepEqual(result.breakdown, {
    technicalSpecScore: 0,
    verifiedBenchmarkScore: 0,
    intentQnaScore: 0,
    comparativeScore: 0,
    machineReadabilityScore: 0,
  });
  assert.equal(result.suggestions.length, 1);
});

test('hasStructuredData with otherwise empty data still scores the baseline floor, not zero', () => {
  const result = calculateGeoScore(baseProduct({ hasStructuredData: true }));
  assert.deepEqual(result.breakdown, {
    technicalSpecScore: 4,
    verifiedBenchmarkScore: 3,
    intentQnaScore: 4,
    comparativeScore: 2,
    machineReadabilityScore: 2,
  });
  assert.equal(result.totalScore, 15);
  assert.equal(result.grade, 'D');
  assert.equal(result.suggestions.length, 5);
});

test('lab evidence score picks up a single grounded fact (e.g. "50%") but stays below the 3-fact tier', () => {
  const block: GeoStructuredBlock = {
    id: 'b1',
    type: 'table',
    title: '스펙',
    items: [{ key: '수분 함량', value: '50%' }],
    recommendedPlacement: 'top',
    placementReason: 'x',
  };
  const result = calculateGeoScore(
    baseProduct({ hasStructuredData: true, blocks: [block] }),
  );
  assert.equal(result.breakdown.verifiedBenchmarkScore, 12);
});

test('lab evidence score recognizes uppercase cert markers (KTR/FITI/KC) with no other keyword present', () => {
  const block: GeoStructuredBlock = {
    id: 'b1',
    type: 'table',
    title: '인증',
    items: [
      { key: 'KTR', value: '통과' },
      { key: 'FITI', value: '통과' },
      { key: 'KC', value: '부착' },
    ],
    recommendedPlacement: 'top',
    placementReason: 'x',
  };
  const result = calculateGeoScore(
    baseProduct({ hasStructuredData: true, blocks: [block] }),
  );
  assert.equal(result.breakdown.verifiedBenchmarkScore, 23);
});

test('a fully-grounded product scores near the top and produces no suggestions', () => {
  const specBlock: GeoStructuredBlock = {
    id: 'b1',
    type: 'table',
    title: '기술 규격 & Q&A 문답 비교 차별점',
    items: [
      { key: '중량', value: '500g' },
      { key: '용량', value: '1000ml' },
      { key: '두께', value: '5mm' },
      { key: '전력', value: '10w' },
      { key: '전압', value: '220v' },
      { key: '보증', value: '1년' },
      { key: 'KC 인증번호', value: 'KC12345' },
      { key: '공인 시험성적서', value: 'FITI-2026-001' },
      { key: '임상 결과', value: '개선율 82%' },
    ],
    recommendedPlacement: 'top',
    placementReason: 'x',
  };

  const result = calculateGeoScore(
    baseProduct({
      hasStructuredData: true,
      blocks: [specBlock],
      faqs: [
        { question: 'q1', answer: 'a1' },
        { question: 'q2', answer: 'a2' },
        { question: 'q3', answer: 'a3' },
      ],
      geoSearchTags: ['원룸', '캠핑', '자취'],
      jsonLd: { '@type': 'Product' },
      segmentedImages: [
        {
          id: 'img1',
          url: 'blob:x',
          originalName: 'a.jpg',
          section: 'hero',
          alt: '제품 정면 상세 이미지',
        },
      ],
    }),
  );

  assert.equal(result.breakdown.technicalSpecScore, 24);
  assert.equal(result.breakdown.verifiedBenchmarkScore, 23);
  assert.equal(result.breakdown.intentQnaScore, 19);
  assert.equal(result.breakdown.comparativeScore, 14);
  assert.equal(result.breakdown.machineReadabilityScore, 14);
  assert.equal(result.totalScore, 94);
  assert.equal(result.grade, 'S');
  assert.deepEqual(result.suggestions, []);
});
