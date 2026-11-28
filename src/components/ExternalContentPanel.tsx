'use client';

import { ExternalContentChannel, ExtractedProductData } from '@/types/product';
import { useState } from 'react';
import { CheckIcon, CopyIcon, MegaphoneIcon } from './ui/icons';

interface ExternalContentPanelProps {
  data: ExtractedProductData;
}

const CHANNEL_LABELS: Record<ExternalContentChannel, string> = {
  community: '🗨️ 커뮤니티 게시글',
  blog: '📝 블로그 리뷰',
  sns: '📸 SNS 캡션',
};

export function ExternalContentPanel({
  data,
}: Readonly<ExternalContentPanelProps>) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const items = data.externalSeedingContent || [];

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      alert('클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg space-y-5 p-5 sm:p-6">
      {/* Header Banner */}
      <div className="pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-apple-sm bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
            <MegaphoneIcon size={16} />
          </span>
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight">
            외부 확산 콘텐츠 추천
          </h2>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60 whitespace-nowrap shrink-0">
            Tier 1 인용 확률 보강
          </span>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          아래 문구는 <strong>이런 형식/구조로 작성하면</strong> 브랜드명을
          모르는 상황 기반 검색(Tier 1)에서 AI가 이 상품을 발견·인용할
          확률이 올라간다는 것을 보여주는 <strong>참고용 예시</strong>입니다.
          그대로 게시하는 용도가 아닙니다.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="p-4 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
          입력된 데이터에서 외부 확산 콘텐츠를 뒷받침할 실제 근거(정량 스펙,
          실사용 정보 등)를 찾지 못해 추천 문구를 생성하지 않았습니다. 스펙,
          인증, 실사용 정보를 추가로 입력하면 다시 생성됩니다.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item, idx) => {
            const key = `${item.channel}-${idx}`;
            const copied = copiedKey === key;
            const copyText = `${item.title}\n\n${item.body}`;
            return (
              <div
                key={key}
                className="p-4 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    {CHANNEL_LABELS[item.channel]}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(key, copyText)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                      copied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300'
                    }`}
                  >
                    {copied ? (
                      <>
                        <CheckIcon size={11} />
                        <span>복사 완료!</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon size={11} />
                        <span>예시 복사</span>
                      </>
                    )}
                  </button>
                </div>

                {item.title && (
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-relaxed">
                    {item.title}
                  </p>
                )}
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Usage Notice */}
      <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 rounded-apple-lg border border-amber-200 dark:border-amber-900/50 text-xs flex items-start gap-2.5">
        <span className="text-base leading-none">💡</span>
        <div className="space-y-0.5 text-zinc-700 dark:text-zinc-300 text-xs leading-relaxed">
          <strong className="text-amber-950 dark:text-amber-200 font-bold block">
            그대로 복사해서 게시하지 마세요 — 형식 참고용 예시입니다
          </strong>
          <p>
            온페이지(상세페이지) 구조화만으로는 도달할 수 없는{' '}
            <strong>완전 무지·상황 탐색(Tier 1)</strong> 검색에서, 이런
            형식/구조의 글이 실제 인용 확률을 높인다는 것을 보여주는
            예시입니다. 실제 커뮤니티·블로그·SNS에 게시할 때는 반드시 본인의
            경험과 표현으로 다시 작성해서 올려주세요 — 예시 문구를 그대로
            붙여넣으면 실제 사용 후기가 아닌 조작된 게시물로 보일 수 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
