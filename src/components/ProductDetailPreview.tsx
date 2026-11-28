'use client';

import { SITE_THEME_PALETTE } from '@/lib/geo/generator';
import { ExtractedProductData, GeoStructuredBlock } from '@/types/product';
import { useState } from 'react';
import {
  CompassIcon,
  GridIcon,
  ImageIcon,
  SparklesIcon,
  TableIcon,
} from './ui/icons';

interface ProductDetailPreviewProps {
  data: ExtractedProductData;
}

function getPlacementKorean(
  placement: GeoStructuredBlock['recommendedPlacement'],
): { label: string; color: string } {
  switch (placement) {
    case 'top':
      return {
        label: '상세페이지 최상단',
        color:
          'text-indigo-600 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-400 dark:border-indigo-900/60',
      };
    case 'between_hero_and_features':
      return {
        label: '본문 중간 (히어로 직후)',
        color:
          'text-blue-600 bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900/60',
      };
    case 'after_features':
      return {
        label: '본문 중간 (특장점 직후)',
        color:
          'text-cyan-800 bg-cyan-50 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-400 dark:border-cyan-900/60',
      };
    case 'bottom_spec':
    default:
      return {
        label: '상세페이지 최하단',
        color:
          'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900/60',
      };
  }
}

function renderItemValue(value: string) {
  if (!value) return null;
  if (value.includes('[확인 필요')) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 text-amber-800 dark:text-amber-200 text-xs font-semibold">
        <span>⚠️</span>
        <span>{value}</span>
      </span>
    );
  }
  return value;
}

function renderBlock(
  block: GeoStructuredBlock,
  index: number,
  primaryColor: string,
  bgColor: string,
  borderColor: string,
) {
  const isGrid = block.type === 'grid';
  const hasStandardSubtitle =
    block.geoStandardTitle && block.geoStandardTitle !== block.title;

  return (
    <div
      key={`block-render-${index}-${block.id || block.title}`}
      className="space-y-3 pt-2"
    >
      <div
        className="space-y-1 pb-1.5 border-b-2"
        style={{ borderColor: primaryColor }}
      >
        {hasStandardSubtitle && (
          <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400 block tracking-tight">
            [GEO 인용 표준] {block.geoStandardTitle}
          </span>
        )}
        <div className="flex items-center gap-2">
          {isGrid ? (
            <GridIcon size={16} style={{ color: primaryColor }} />
          ) : (
            <TableIcon size={16} style={{ color: primaryColor }} />
          )}
          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            {block.title}
          </h3>
        </div>
      </div>

      {isGrid ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {block.items.map((item, idx) => (
            <div
              key={`grid-item-${idx}-${item.key || ''}`}
              className="border rounded-apple-lg p-4 space-y-1.5"
              style={{ backgroundColor: '#ffffff', borderColor }}
            >
              <div
                className="text-xs font-bold"
                style={{ color: primaryColor }}
              >
                {item.key}
              </div>
              <div className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                {renderItemValue(item.value)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="border rounded-apple-lg overflow-hidden"
          style={{ borderColor }}
        >
          <table className="w-full text-xs text-left">
            <tbody>
              {block.items.map((item, idx) => (
                <tr
                  key={`table-row-${idx}-${item.key || ''}`}
                  className="border-b last:border-0"
                  style={{
                    backgroundColor: idx % 2 === 0 ? '#ffffff' : bgColor,
                    borderColor,
                  }}
                >
                  <th
                    scope="row"
                    className="w-1/3 py-3.5 px-4 font-semibold text-zinc-600 dark:text-zinc-400 border-r align-top"
                    style={{ borderColor }}
                  >
                    {item.key}
                  </th>
                  <td className="py-3.5 px-4 text-zinc-900 dark:text-zinc-100 leading-relaxed align-top">
                    {renderItemValue(item.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Falls back to a generic "existing image area" placeholder on load failure
 * (e.g. a blob: URL that died across a page reload) instead of hiding the
 * slot or substituting an unrelated stock photo - never claim a specific
 * image when none could actually be shown.
 */
function ImageThumbnail({ src, alt }: Readonly<{ src: string; alt: string }>) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className="aspect-square w-full rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 flex flex-col items-center justify-center gap-1.5 text-zinc-600 dark:text-zinc-400 p-2 text-center"
        title={alt}
      >
        <ImageIcon size={20} />
        <span className="text-[11px] font-semibold leading-tight">
          기존 이미지 영역
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="aspect-square w-full rounded-xl border border-zinc-200 dark:border-zinc-800 object-cover bg-zinc-100 dark:bg-zinc-800"
    />
  );
}

export function ProductDetailPreview({
  data,
}: Readonly<ProductDetailPreviewProps>) {
  const primaryColor = SITE_THEME_PALETTE.primary;
  const bgColor = SITE_THEME_PALETTE.bg;
  const borderColor = SITE_THEME_PALETTE.border;

  const blocks = data.blocks || [];

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg overflow-hidden">
      {/* Viewer Header */}
      <div className="bg-zinc-50 dark:bg-zinc-800/60 px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5 whitespace-nowrap">
          <span>구조화 SEO/GEO 결과물 &amp; 권장 배치 뷰어</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap shrink-0">
            100% 인라인 스타일
          </span>
        </div>
      </div>

      {/* Structured Content Layout */}
      <div className="max-w-3xl mx-auto p-5 sm:p-8 space-y-6">
        {/* Inconsistent Inputs Warning Banner */}
        {data.isInputConsistent === false && (
          <div className="p-5 rounded-2xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center font-bold text-sm shrink-0">
                ✕
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-red-900 dark:text-red-200">
                  다중 입력 소스 간 상품 불일치 감지 (구조화 불가)
                </h4>
                <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">
                  {data.inconsistencyReason ||
                    '입력된 이미지, URL, 직접 기입 메모의 상품 정보가 서로 일치하지 않아 잘못된 데이터 합성을 방지하기 위해 생성을 중단했습니다.'}
                </p>
              </div>
            </div>

            {data.sourceBreakdown && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-red-200/60 dark:border-red-900/40 text-xs">
                {data.sourceBreakdown.imageProduct && (
                  <div className="bg-white/80 dark:bg-zinc-900/80 p-2.5 rounded-xl border border-red-100 dark:border-red-950">
                    <span className="font-bold text-zinc-500 dark:text-zinc-400 block text-xs">
                      📸 이미지 분석 대상:
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {data.sourceBreakdown.imageProduct}
                    </span>
                  </div>
                )}
                {data.sourceBreakdown.urlProduct && (
                  <div className="bg-white/80 dark:bg-zinc-900/80 p-2.5 rounded-xl border border-red-100 dark:border-red-950">
                    <span className="font-bold text-zinc-500 dark:text-zinc-400 block text-xs">
                      🔗 URL 분석 대상:
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {data.sourceBreakdown.urlProduct}
                    </span>
                  </div>
                )}
                {data.sourceBreakdown.manualProduct && (
                  <div className="bg-white/80 dark:bg-zinc-900/80 p-2.5 rounded-xl border border-red-100 dark:border-red-950">
                    <span className="font-bold text-zinc-500 dark:text-zinc-400 block text-xs">
                      ✍️ 직접 기입 내용:
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {data.sourceBreakdown.manualProduct}
                    </span>
                  </div>
                )}
              </div>
            )}

            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              💡 <strong>해결 방법:</strong> 상단의 입력창에서 서로 다른 상품의
              정보나 URL을 삭제하신 후 다시 생성해주세요.
            </p>
          </div>
        )}

        {/* Original Image Gallery */}
        {data.originalImages && data.originalImages.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ImageIcon size={14} />
              <span>원본 상세 이미지</span>
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {data.originalImages.map((src, idx) => (
                <ImageThumbnail
                  key={`preview-image-${idx}-${src}`}
                  src={src}
                  alt={`${data.title || '상품'} 상세 이미지 ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* 1. GEO Search Intent Hashtags Bar */}
        {data.geoSearchTags && data.geoSearchTags.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 block">
              추출된 GEO 검색 인텐트 해시태그
            </span>
            <div className="flex flex-wrap gap-2">
              {data.geoSearchTags.map((tag, idx) => (
                <span
                  key={`preview-tag-${idx}-${tag}`}
                  className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60 whitespace-nowrap shrink-0"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 2. Recommended Placement Guide Table */}
        {blocks.length > 0 && (
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
              <CompassIcon size={15} className="text-blue-500" />
              <span>상세페이지 반영 시 권장 배치 가이드</span>
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-700">
                    <th className="py-2 px-3 font-bold text-zinc-700 dark:text-zinc-300 w-1/4 whitespace-nowrap">
                      구조화 블록
                    </th>
                    <th className="py-2 px-3 font-bold text-zinc-700 dark:text-zinc-300 w-1/3 whitespace-nowrap">
                      추천 삽입 위치
                    </th>
                    <th className="py-2 px-3 font-bold text-zinc-700 dark:text-zinc-300">
                      최적화 근거
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {blocks.map((b, idx) => {
                    const place = getPlacementKorean(b.recommendedPlacement);
                    return (
                      <tr
                        key={`placement-row-${idx}-${b.id || b.title}`}
                        className="border-b last:border-0 border-zinc-100 dark:border-zinc-800"
                      >
                        <td className="py-2.5 px-3 font-semibold text-zinc-800 dark:text-zinc-200">
                          {b.title}
                          {b.type === 'grid' && b.items.length > 1 && (
                            <span className="ml-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                              (카드 {b.items.length}개로 분리 렌더링)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block text-xs font-bold px-2 py-0.5 rounded-md border whitespace-nowrap shrink-0 ${place.color}`}
                          >
                            {place.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400">
                          {b.placementReason ||
                            '검색엔진 인덱싱 및 전환 최적화'}
                        </td>
                      </tr>
                    );
                  })}
                  {data.faqs && data.faqs.length > 0 && (
                    <tr className="border-b last:border-0 border-zinc-100 dark:border-zinc-800">
                      <td className="py-2.5 px-3 font-semibold text-zinc-800 dark:text-zinc-200">
                        자주 묻는 질문 (FAQ &bull; 실사용 해결 문답)
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block text-xs font-bold px-2 py-0.5 rounded-md border whitespace-nowrap shrink-0 ${getPlacementKorean('bottom_spec').color}`}
                        >
                          {getPlacementKorean('bottom_spec').label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-zinc-500 dark:text-zinc-400">
                        구매 결정 직전 남은 의문을 해소하도록 항상 상세페이지
                        최하단(구조화 블록 다음)에 고정 배치
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. Pure Visual Asset Diagnostic Message (If no specs) */}
        {!data.hasStructuredData && blocks.length === 0 && (
          <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 flex items-start gap-3">
            <SparklesIcon
              size={18}
              className="text-amber-500 shrink-0 mt-0.5"
            />
            <div className="space-y-1">
              <div className="text-xs font-bold text-amber-800 dark:text-amber-200">
                구조화할 정보 없음: 연출·분위기 이미지
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {data.emptyReasonMessage ||
                  '이 이미지는 브랜드·연출 컷이라 표로 정리할 스펙이나 문구가 없습니다. 원본 이미지를 그대로 쓰는 것을 권장합니다.'}
              </p>
            </div>
          </div>
        )}

        {/* 4. Rendered Semantic Blocks (Tables / Grids) */}
        <div className="space-y-6">
          {blocks.map((b, idx) =>
            renderBlock(b, idx, primaryColor, bgColor, borderColor),
          )}
        </div>

        {/* 5. Rendered FAQ Section */}
        {data.faqs && data.faqs.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div
              className="flex items-center gap-2 pb-1.5 border-b-2"
              style={{ borderColor: primaryColor }}
            >
              <SparklesIcon size={16} style={{ color: primaryColor }} />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                자주 묻는 질문 (FAQ &bull; 실사용 해결 문답)
              </h3>
            </div>

            <div className="space-y-2.5">
              {data.faqs.map((faq, idx) => (
                <div
                  key={`preview-faq-${idx}-${faq.question}`}
                  className="border rounded-apple-lg p-4 space-y-1.5"
                  style={{ backgroundColor: '#ffffff', borderColor }}
                >
                  <div
                    className="text-xs font-bold flex items-center gap-1.5"
                    style={{ color: primaryColor }}
                  >
                    <span>Q.</span>
                    <span>{faq.question}</span>
                  </div>
                  <div className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed pl-4">
                    A. {faq.answer}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
