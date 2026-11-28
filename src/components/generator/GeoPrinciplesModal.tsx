'use client';

import { XIcon } from '@/components/ui/icons';
import {
  GEO_CITATION_SOURCES,
  GEO_COVERAGE_LABEL,
  GEO_MULTI_SELLER_AXES,
  GEO_SEARCH_TIERS,
  GeoCoverage,
} from '@/lib/geo-principles-data';
import { useEffect } from 'react';

interface GeoPrinciplesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const getCoverageBadgeClass = (coverage: GeoCoverage): string => {
  switch (coverage) {
    case 'on-page':
      return 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300';
    case 'draft-assist':
      return 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200/80 dark:border-blue-900/50 text-blue-800 dark:text-blue-300';
    case 'external':
      return 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 border-dashed';
  }
};

const getCardBorderClass = (coverage: GeoCoverage): string => {
  switch (coverage) {
    case 'on-page':
      return 'border-emerald-200/80 dark:border-emerald-900/50';
    case 'draft-assist':
      return 'border-blue-200/80 dark:border-blue-900/50';
    case 'external':
      return 'border-amber-300/80 dark:border-amber-800/60 border-dashed';
  }
};

export function GeoPrinciplesModal({
  isOpen,
  onClose,
}: Readonly<GeoPrinciplesModalProps>) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock background scroll while the dimmed backdrop is up; restore on close.
  // The scrolling element in this app is <html>, not <body>, so both must be locked.
  useEffect(() => {
    if (!isOpen) return;
    const html = document.documentElement;
    const originalHtmlOverflow = html.style.overflow;
    const originalBodyOverflow = document.body.style.overflow;
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = originalHtmlOverflow;
      document.body.style.overflow = originalBodyOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      open
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs w-full h-full max-w-none max-h-none border-0 animate-in fade-in duration-200"
      aria-labelledby="geo-principles-modal-title"
    >
      <button
        type="button"
        aria-label="배경 클릭하여 닫기"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-transparent cursor-default -z-10 focus:outline-hidden"
        tabIndex={-1}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 max-w-2xl w-full flex flex-col max-h-[85vh] overflow-hidden">
        <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 shrink-0">
          <div>
            <h3
              id="geo-principles-modal-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
            >
              GEO 인용 원칙 & 이 프로젝트의 커버 범위
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              GEO 업계에서 통상 꼽는 5대 인용 소스와 3단계 검색 의도를 기준으로,
              어디까지 자동화되고 어디부터 외부 활동이 필요한지 보여줍니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="모달 닫기"
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 geo-custom-scroll flex-1">
          <section className="space-y-2.5">
            <h4 className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
              AI가 가장 많이 인용하는 5대 핵심 소스
            </h4>
            <div className="space-y-2">
              {GEO_CITATION_SOURCES.map((source) => (
                <div
                  key={source.id}
                  className={`p-3 rounded-apple-sm border bg-zinc-50/60 dark:bg-zinc-800/30 ${getCardBorderClass(source.coverage)}`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {source.rank}. {source.title}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getCoverageBadgeClass(source.coverage)}`}
                    >
                      {GEO_COVERAGE_LABEL[source.coverage]}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    {source.description}
                  </p>
                  <p className="text-[11px] text-zinc-700 dark:text-zinc-300 mt-1 leading-relaxed">
                    {source.coverageNote}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h4 className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
              3단계 소비자 검색 의도별 의존 소스
            </h4>
            <div className="space-y-2">
              {GEO_SEARCH_TIERS.map((tier) => (
                <div
                  key={tier.id}
                  className={`p-3 rounded-apple-sm border bg-zinc-50/60 dark:bg-zinc-800/30 ${getCardBorderClass(tier.coverage)}`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {tier.label}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getCoverageBadgeClass(tier.coverage)}`}
                    >
                      {GEO_COVERAGE_LABEL[tier.coverage]}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    {tier.description}
                  </p>
                  <div className="flex items-center gap-1 flex-wrap mt-1.5">
                    {tier.relatedSourceIds.map((sourceId) => {
                      const source = GEO_CITATION_SOURCES.find(
                        (s) => s.id === sourceId,
                      );
                      if (!source) return null;
                      return (
                        <span
                          key={sourceId}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        >
                          {source.rank}. {source.title}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-zinc-700 dark:text-zinc-300 mt-1.5 leading-relaxed">
                    {tier.coverageNote}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h4 className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
              동일 상품 · 여러 판매처 경쟁에서 인용을 가르는 축
            </h4>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
              같은 상품을 여러 판매처가 팔아도, AI는 사이트를 통째로 추천하지
              않고 방금 답변의 근거로 쓴 그 상세페이지 URL을 건넵니다. 즉
              인용은 사이트 단위가 아니라 페이지 단위로 결정됩니다.
            </p>
            <div className="space-y-2">
              {GEO_MULTI_SELLER_AXES.map((axis) => (
                <div
                  key={axis.id}
                  className={`p-3 rounded-apple-sm border bg-zinc-50/60 dark:bg-zinc-800/30 ${getCardBorderClass(axis.coverage)}`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {axis.title}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getCoverageBadgeClass(axis.coverage)}`}
                    >
                      {GEO_COVERAGE_LABEL[axis.coverage]}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    {axis.description}
                  </p>
                  <p className="text-[11px] text-zinc-700 dark:text-zinc-300 mt-1 leading-relaxed">
                    {axis.coverageNote}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 rounded-apple-sm text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed">
            💡 온페이지 구조화(스키마 4, 5)만으로는 인용률 최고 등급을 보장하지
            않습니다. 리스티클·전문 리뷰·커뮤니티 시딩 등 외부 채널이 함께
            쌓여야 교차 검증 신뢰도가 올라가고, 특히 Tier 1(완전 무지 상황
            탐색) 검색에서는 외부 채널이 없으면 AI가 이 상품을 애초에
            발견하지 못합니다.
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-3.5 sm:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 rounded-apple-sm transition-colors cursor-pointer"
          >
            확인 및 닫기
          </button>
        </div>
      </div>
    </dialog>
  );
}
