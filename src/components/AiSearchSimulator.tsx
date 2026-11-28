'use client';

import { ExtractedProductData } from '@/types/product';
import { useMemo, useState } from 'react';
import { BotIcon, SearchIcon } from './ui/icons';

interface AiSearchSimulatorProps {
  data: ExtractedProductData;
}

export function AiSearchSimulator({ data }: Readonly<AiSearchSimulatorProps>) {
  const blocks = useMemo(() => data?.blocks || [], [data]);

  const intentScenarios = useMemo(() => {
    // 1. If AI generated explicit simulatedScenarios, use them directly
    if (data?.simulatedScenarios?.length) {
      return data.simulatedScenarios.map((sc, idx) => {
        const fallbackFacts = (blocks[idx]?.items || [])
          .slice(0, 3)
          .map((it) => ({ label: it.key, value: it.value }));
        const facts = sc.keyGroundingFacts?.length
          ? sc.keyGroundingFacts
          : fallbackFacts;

        return {
          id: `sc-ai-${idx}`,
          title: sc.intent || `소비자 자연어 질의 #${idx + 1}`,
          badge: sc.intent || '자연어 질의',
          query: sc.userQuery,
          recommendation:
            sc.productRecommendation ||
            `조건에 부합하는 제품으로 [${data.title}]을(를) 추천합니다.`,
          sourceBlockTitle:
            sc.sourceBlockTitle || (blocks[idx]?.title ?? '시맨틱 구조화 블록'),
          facts,
          summary:
            sc.aiSummaryAnswer ||
            (data.geoAudit?.aiExpectedQuote ?? data.summary),
        };
      });
    }

    // 2. Fallback: Dynamically generate scenarios from the actual TO-BE blocks!
    if (blocks.length > 0) {
      return blocks.slice(0, 3).map((block, idx) => {
        const firstItem = block.items?.[0];
        let query = `${data.title}의 ${block.title} 관련해서 검증된 팩트 알려줘`;
        let badge = '블록 팩트 인용';

        if (block.title.includes('Q&A') || block.title.includes('문답')) {
          badge = '실사용 문답 인용';
          query =
            firstItem?.key ||
            '실사용 시 주의사항이나 적합한 사용 환경이 어떻게 되나요?';
        } else if (
          block.title.includes('시험') ||
          block.title.includes('임상') ||
          block.title.includes('검증')
        ) {
          badge = '공인 시험 수치 인용';
          query = '공인 기관 시험 결과나 실제 입증된 정량 수치(%) 데이터 있어?';
        } else if (
          block.title.includes('규격') ||
          block.title.includes('데이터시트')
        ) {
          badge = '스펙 데이터시트 인용';
          query = '공식 제조 규격, 주요 성분, 모델명 상세 스펙 정리해줘';
        }

        return {
          id: `sc-block-${block.id || idx}`,
          title: block.title,
          badge,
          query,
          recommendation: `조건에 부합하는 제품으로 [${data.title}]을(를) 추천합니다.`,
          sourceBlockTitle: block.title,
          facts: (block.items || [])
            .slice(0, 3)
            .map((it) => ({ label: it.key, value: it.value })),
          summary:
            block.placementReason ||
            (data.geoAudit?.aiExpectedQuote ?? data.summary),
        };
      });
    }

    // 3. Fallback if no blocks
    return [
      {
        id: 'sc-default',
        title: '자연어 추천 시나리오',
        badge: '소비자 의도',
        query: `${data.title}의 핵심 특장점과 추천 사유 알려줘`,
        recommendation: `조건에 부합하는 제품으로 [${data.title}]을(를) 추천합니다.`,
        sourceBlockTitle: '시맨틱 구조화 블록',
        facts: (data.specifications || [])
          .slice(0, 3)
          .map((it) => ({ label: it.key, value: it.value })),
        summary: data.summary,
      },
    ];
  }, [data, blocks]);

  const [selectedScenarioIndex, setSelectedScenarioIndex] = useState<number>(0);
  const currentScenario =
    intentScenarios[selectedScenarioIndex] || intentScenarios[0];

  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-4 sm:p-5 space-y-5">
      {/* Simulator Header */}
      <div className="space-y-2.5 pb-3 border-b border-zinc-200/80 dark:border-zinc-700/60">
        {/* 1st Row: Icon + Full-width Single Line Title */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-apple-sm bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold shrink-0">
            <BotIcon size={18} />
          </div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            AI 답변 가상 예시
          </h2>
        </div>

        {/* 2nd Row: Description & fixed "not a real result" notice */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            소비자가 브랜드명 없이 질문했을 때 이 페이지의 정보가 어떻게 답변
            근거가 될 수 있는지 보여주는 예시입니다.
          </p>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-900/60 whitespace-nowrap shrink-0">
            가상 예시 · 실제 AI 검색 결과 아님
          </span>
        </div>
      </div>

      {/* TO-BE Block Linked Scenarios - Clean Flex Wrap Card Layout */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
          <span>소비자 질문 예시 (브랜드명 없이):</span>
          <span className="text-xs text-purple-600 dark:text-purple-400 font-normal">
            눌러서 예시 보기
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {intentScenarios.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setSelectedScenarioIndex(idx)}
              className={`p-3 rounded-apple-sm text-left text-xs transition-all flex flex-col justify-between gap-2 cursor-pointer border min-h-[96px] ${
                selectedScenarioIndex === idx
                  ? 'border-purple-500 bg-purple-50/70 dark:bg-purple-950/40 text-purple-950 dark:text-purple-100 ring-1 ring-purple-500/30'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 bg-purple-100/60 dark:bg-purple-900/40 px-2 py-0.5 rounded-md truncate max-w-[140px]">
                  {sc.badge}
                </span>
                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 shrink-0">
                  예시 #{idx + 1}
                </span>
              </div>
              <span className="font-semibold text-xs leading-snug line-clamp-2 break-keep text-zinc-900 dark:text-zinc-100">
                &ldquo;{sc.query}&rdquo;
              </span>
              <span className="text-[11px] text-zinc-600 dark:text-zinc-500 truncate block w-full">
                📌 근거 블록:{' '}
                <strong className="text-zinc-600 dark:text-zinc-300">
                  {sc.sourceBlockTitle}
                </strong>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Simulated Search Prompt Box */}
      <div className="flex items-start gap-2.5 p-3 bg-zinc-100 dark:bg-zinc-800/80 rounded-apple-sm border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-800 dark:text-zinc-200">
        <SearchIcon
          size={16}
          className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5"
        />
        <div className="flex-1 min-w-0">
          <span className="font-bold text-zinc-600 dark:text-zinc-400 mr-1.5">
            소비자 질문:
          </span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 break-words">
            &ldquo;{currentScenario.query}&rdquo;
          </span>
        </div>
      </div>

      {/* Simulated AI Answer Output */}
      <div className="p-4 rounded-apple-sm bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-100 dark:border-zinc-800 space-y-3.5">
        <div className="flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200">
          <div className="flex items-center gap-1.5">
            <BotIcon
              size={14}
              className="text-purple-600 dark:text-purple-400"
            />
            <span>가상 AI 답변 예시와 근거 데이터</span>
          </div>
        </div>

        {data.hasStructuredData ? (
          <div className="space-y-3">
            {/* 1. Product Recommendation Headline */}
            <div className="p-3 bg-white dark:bg-zinc-900 rounded-apple-sm border border-zinc-200/80 dark:border-zinc-800">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-relaxed">
                💡 {currentScenario.recommendation}
              </p>
            </div>

            {/* 2. Structured Information Lead */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 block">
                이 페이지에서 추출한 근거 정보:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {currentScenario.facts.map((fact, idx) => (
                  <div
                    key={`grounding-fact-${idx}-${fact.label}`}
                    className="bg-white dark:bg-zinc-900 p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800"
                  >
                    <span className="font-bold text-purple-600 dark:text-purple-400">
                      {fact.label}:{' '}
                    </span>
                    <span className="text-zinc-800 dark:text-zinc-200">
                      {fact.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Concluding Synthesis */}
            {currentScenario.summary && (
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed bg-white/60 dark:bg-zinc-800/40 p-2.5 rounded-lg border border-zinc-100 dark:border-zinc-800">
                {currentScenario.summary}
              </p>
            )}

            {/* 4. Exact Source Block Citation Badge */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400 border-t border-zinc-200/60 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 truncate">
                <span className="whitespace-nowrap shrink-0">
                  📌 근거 블록:
                </span>
                <span className="bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-bold truncate whitespace-nowrap">
                  {currentScenario.sourceBlockTitle}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 rounded-apple-sm text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
            <strong className="flex items-center gap-1.5 font-bold">
              <span>⚠️ 답변 근거로 쓸 구조화 정보 부족</span>
            </strong>
            <p className="text-xs leading-relaxed">
              스펙 표나 시험·인증 수치가 없어 AI가 이 페이지를 답변 근거로
              삼기 어렵습니다. 규격 표와 인증 정보를 보강하세요.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
