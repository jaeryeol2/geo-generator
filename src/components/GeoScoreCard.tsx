'use client';

import { GeoAiAudit, GeoScore } from '@/types/product';
import { BotIcon, ShieldCheckIcon, SparklesIcon } from './ui/icons';

interface GeoScoreCardProps {
  score?: GeoScore;
  geoAudit?: GeoAiAudit;
}

// Grade badge backgrounds are one shade darker than Tailwind's default 500
// (bg-*-600/700) to keep white text at >=4.5:1 contrast - confirmed via
// Lighthouse for the red/D badge (bg-red-500 measured 3.8:1, failing);
// the others are darkened on the same basis since yellow-500/orange-500
// with white text are known-worse offenders in Tailwind's default palette.
const GRADE_DEFINITIONS = [
  {
    grade: 'S',
    range: '90~100점',
    label: '구조화 완결',
    desc: '스펙 표·시험/인증 수치·Q&A·JSON-LD가 모두 텍스트로 구조화됨',
    color: 'bg-emerald-700 text-white',
  },
  {
    grade: 'A',
    range: '80~89점',
    label: '구조화 충분',
    desc: '핵심 스펙과 Q&A가 텍스트로 구조화됨',
    color: 'bg-blue-600 text-white',
  },
  {
    grade: 'B',
    range: '70~79점',
    label: '보강 권장',
    desc: '기본 텍스트는 있으나 표/구조화 보강 필요',
    color: 'bg-yellow-800 text-white',
  },
  {
    grade: 'C',
    range: '50~69점',
    label: '보강 필요',
    desc: '스펙 누락 및 텍스트 캡처 의존도 높음',
    color: 'bg-orange-600 text-white',
  },
  {
    grade: 'D',
    range: '0~49점',
    label: '구조화 부족',
    desc: '정보 대부분이 이미지 안에 있어 텍스트로 읽을 수 없음',
    color: 'bg-red-600 text-white',
  },
];

export function GeoScoreCard({ score, geoAudit }: Readonly<GeoScoreCardProps>) {
  // score is always recomputed client-side (providers.ts), so there is no
  // fallback number - a made-up 92/'S' used to show when it was missing.
  if (!score) return null;

  const currentTotal = score.totalScore;
  const currentGrade = score.grade;
  const gradeInfo =
    GRADE_DEFINITIONS.find((def) => def.grade === currentGrade) ??
    GRADE_DEFINITIONS.at(-1);
  if (!gradeInfo) return null;

  return (
    <div className="bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-4 sm:p-5 space-y-5 h-[640px] overflow-y-auto geo-custom-scroll">
      {/* Card Header */}
      <div className="space-y-2.5 pb-3 border-b border-zinc-200/80 dark:border-zinc-700/60">
        {/* 1st Row: Icon + Full-width Single Line Title */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-apple-sm bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold shrink-0">
            <ShieldCheckIcon size={18} />
          </div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            {geoAudit
              ? '기존 페이지 진단 & 구조화 점수'
              : '상세페이지 구조화 점수'}
          </h2>
        </div>

        {/* 2nd Row: Subtitle / Description & Badges */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            정보가 텍스트로 구조화된 정도 (AI 인용률 예측치가 아님)
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 flex items-center gap-1 whitespace-nowrap shrink-0">
              <BotIcon size={12} className="text-blue-500" />
              <span>{geoAudit ? '기존 URL 대조' : 'AI 신규 진단'}</span>
            </span>

            {/* Grade Badge with Interactive Hover Tooltip */}
            <div className="relative group/grade-tooltip inline-flex items-center">
              <button
                type="button"
                aria-label={`등급 ${gradeInfo.grade} (${gradeInfo.label}) - 등급 기준 보기`}
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 cursor-help transition-all hover:ring-2 hover:ring-offset-1 hover:ring-zinc-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 border-0 ${gradeInfo.color}`}
              >
                <span>
                  등급 {gradeInfo.grade} ({gradeInfo.label})
                </span>
                <span className="ml-1 opacity-80 text-[11px]">ⓘ</span>
              </button>

              {/* Floating Tooltip Box */}
              <div className="absolute right-0 top-full mt-2 hidden group-hover/grade-tooltip:block group-focus-within/grade-tooltip:block z-50 w-72 sm:w-80 p-3.5 bg-zinc-900 dark:bg-zinc-950 text-white rounded-apple-lg border border-zinc-700/80 animate-in fade-in-0 zoom-in-95 duration-150">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2 mb-2.5">
                  <span className="text-xs font-extrabold flex items-center gap-1.5 text-zinc-100">
                    <SparklesIcon size={13} className="text-blue-400" />
                    <span>구조화 등급 기준</span>
                  </span>
                  <span className="text-[11px] text-zinc-400 font-semibold">
                    100점 만점
                  </span>
                </div>

                <div className="space-y-1.5">
                  {GRADE_DEFINITIONS.map((def) => {
                    const isCurrent = def.grade === currentGrade;
                    return (
                      <div
                        key={`grade-def-${def.grade}`}
                        className={`p-2 rounded-apple-sm transition-all text-left flex items-start gap-2 ${
                          isCurrent
                            ? 'bg-zinc-800/90 ring-1 ring-blue-400/60'
                            : 'hover:bg-zinc-800/40'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${def.color}`}
                        >
                          {def.grade} ({def.range})
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-bold text-zinc-200">
                              {def.label}
                            </span>
                            {isCurrent && (
                              <span className="text-[11px] bg-blue-500/30 text-blue-300 font-bold px-1 rounded">
                                현재 등급
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-tight mt-0.5">
                            {def.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AS-IS vs TO-BE Contrast Report */}
      {geoAudit && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* AS-IS (Before) */}
          <div className="p-3.5 rounded-apple-sm bg-red-50/50 dark:bg-red-950/20 border border-red-200/60 dark:border-red-900/40 space-y-2">
            <span className="text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-1.5 whitespace-nowrap">
              <span>🔴 AS-IS (기존 상세페이지)</span>
            </span>

            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {geoAudit.asIsDiagnosis}
            </p>

            {geoAudit.asIsIssues && geoAudit.asIsIssues.length > 0 && (
              <ul className="space-y-1 pt-1.5 border-t border-red-200/40 dark:border-red-900/30">
                {geoAudit.asIsIssues.map((issue) => (
                  <li
                    key={`as-is-issue-${issue}`}
                    className="text-xs text-red-700 dark:text-red-400 font-medium flex items-start gap-1"
                  >
                    <span>&times;</span>
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* TO-BE (After) */}
          <div className="p-3.5 rounded-apple-sm bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <span>🟢 TO-BE (구조화 후)</span>
              </span>
              <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-700 text-white whitespace-nowrap shrink-0">
                {currentTotal}점 ({currentGrade}등급)
              </span>
            </div>

            {geoAudit.aiExpectedQuote && (
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {geoAudit.aiExpectedQuote}
              </p>
            )}

            <div className="pt-1.5 border-t border-emerald-200/40 dark:border-emerald-900/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1">
              <span>✓</span>
              <span>스펙 표 HTML &bull; JSON-LD 구조 예시 생성 완료</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Score Gauge */}
      <div className="flex items-center gap-6 p-4 rounded-apple-sm bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-100 dark:border-zinc-800">
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
            {currentTotal}
          </span>
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
            / 100 점
          </span>
        </div>

        <div className="flex-1 space-y-1.5">
          <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${currentTotal}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            스펙·인증·Q&amp;A가 텍스트로 구조화된 정도입니다. 실제 AI 인용률을
            예측하는 값은 아닙니다.
          </p>
        </div>
      </div>

      {/* 5-Tier GEO-GUIDE Breakdown Progress Bars */}
      {score?.breakdown && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/30 rounded-apple-sm border border-zinc-100 dark:border-zinc-800 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>1. 기술 규격 데이터시트</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {score.breakdown.technicalSpecScore} / 25
              </span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-blue-600 h-full rounded-full"
                style={{
                  width: `${(score.breakdown.technicalSpecScore / 25) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/30 rounded-apple-sm border border-zinc-100 dark:border-zinc-800 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>2. 공인 시험 수치 검증</span>
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                {score.breakdown.verifiedBenchmarkScore} / 25
              </span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-indigo-600 h-full rounded-full"
                style={{
                  width: `${(score.breakdown.verifiedBenchmarkScore / 25) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/30 rounded-apple-sm border border-zinc-100 dark:border-zinc-800 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>3. 검색 의도 Q&amp;A 해결력</span>
              <span className="font-bold text-violet-600 dark:text-violet-400">
                {score.breakdown.intentQnaScore} / 20
              </span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-violet-600 h-full rounded-full"
                style={{
                  width: `${(score.breakdown.intentQnaScore / 20) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/30 rounded-apple-sm border border-zinc-100 dark:border-zinc-800 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>4. 비교 분석 &amp; 차별점</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {score.breakdown.comparativeScore} / 15
              </span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full"
                style={{
                  width: `${(score.breakdown.comparativeScore / 15) * 100}%`,
                }}
              />
            </div>
          </div>

          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/30 rounded-apple-sm border border-zinc-100 dark:border-zinc-800 space-y-1.5 sm:col-span-2 lg:col-span-1">
            <div className="flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>5. Schema.org 기계가독성</span>
              <span className="font-bold text-amber-700 dark:text-amber-400">
                {score.breakdown.machineReadabilityScore} / 15
              </span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-amber-600 h-full rounded-full"
                style={{
                  width: `${(score.breakdown.machineReadabilityScore / 15) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Suggestions / Checklist */}
      {score?.suggestions && score.suggestions.length > 0 && (
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <SparklesIcon size={14} className="text-amber-500" />
            <span>구조화 보강 가이드</span>
          </div>
          <ul className="space-y-1.5">
            {score.suggestions.map((s) => (
              <li
                key={`suggestion-${s}`}
                className="text-xs text-zinc-600 dark:text-zinc-400 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 rounded-lg p-2 flex items-start gap-1.5"
              >
                <span className="text-amber-500 font-bold">&bull;</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ⚠️ AI Analysis & GEO Diagnosis Notice / Guide */}
      <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-700/60">
        <div className="p-3 bg-zinc-100/70 dark:bg-zinc-800/50 rounded-apple-sm border border-zinc-200/80 dark:border-zinc-700/60 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <span>💡 GEO 진단 및 추천 데이터 이용 안내</span>
          </div>
          <ul className="space-y-1 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed list-disc list-inside">
            <li>
              <strong>동적 웹페이지 수집 편차:</strong> 일부 쇼핑몰은 탭
              클릭이나 스크롤 시에만 스펙을 노출하는 동적 구조(AJAX/Lazy-load)를
              사용하여, 사용자가 보는 화면과 AI 검색 봇이 긁어가는 초기 데이터
              사이에 차이가 발생할 수 있습니다.
            </li>
            <li>
              <strong>추천 가이드 참고용 안내:</strong> 본 점수는 정보가 얼마나
              구조화됐는지를 재는 <strong>참고 지표</strong>이며, AI 검색 인용을
              보장하거나 예측하지 않습니다. 실제
              플랫폼 배포 전 제품의 공식 사양 및 인증 정보와 반드시 교차
              확인하시기 바랍니다.
            </li>
            <li>
              <strong>정확도 향상 팁:</strong> 상세페이지 이미지나 텍스트 메모를
              함께 첨부하여 변환하시면 누락 없이 더욱 완벽하고 정밀한 시맨틱
              데이터시트가 생성됩니다.
            </li>
            <li>
              <strong>이 진단이 커버하는 범위:</strong> 본 점수는 &quot;공식
              스펙/인증 데이터가 구조화되어 있는가&quot;를 기준으로 하며, 이는
              소비자가 스펙을 확인하거나 사실을 검증할 때(2·3단계 질문) AI가
              근거로 삼기 쉬운 정보입니다. 다만 브랜드를 모르는 상태의 추천·발견
              질문(1단계)은 전문 리뷰·커뮤니티 후기 등 <strong>이 페이지 밖의
              자료</strong>가 함께 있어야 AI에 노출되기 쉬우므로, 구조화
              작업과 별도로 외부 리뷰·후기 확보도 병행하시길 권장합니다.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
