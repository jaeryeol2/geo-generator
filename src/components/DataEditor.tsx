'use client';

import { generateProductJsonLd } from '@/lib/geo/jsonld';
import { calculateGeoScore } from '@/lib/geo/scorer';
import { internalApiFetch } from '@/lib/http/api-fetch';
import {
  ExtractedProductData,
  GeoStructuredBlock,
  ProductFAQ,
  VLMProviderId,
} from '@/types/product';
import { useEffect, useRef, useState } from 'react';
import { Select } from './ui/Select';
import {
  CompassIcon,
  EditIcon,
  GridIcon,
  PlusIcon,
  SparklesIcon,
  TableIcon,
  TrashIcon,
} from './ui/icons';

interface DataEditorProps {
  data: ExtractedProductData;
  onChange: (updatedData: ExtractedProductData) => void;
  provider: VLMProviderId;
}

const PLACEMENT_OPTIONS = [
  { value: 'top', label: '상세페이지 최상단 (Hero 직전)' },
  { value: 'between_hero_and_features', label: '본문 중간 (히어로 컷 직후)' },
  { value: 'after_features', label: '본문 중간 (특장점 컷 직후)' },
  { value: 'bottom_spec', label: '상세페이지 최하단 (스펙 테이블)' },
] as const;

const COMMIT_DEBOUNCE_MS = 300;

export function DataEditor({
  data,
  onChange,
  provider,
}: Readonly<DataEditorProps>) {
  const [newTagInput, setNewTagInput] = useState('');
  const [newHookInput, setNewHookInput] = useState('');
  const [isReevaluating, setIsReevaluating] = useState(false);

  // Local draft mirrors `data` for instant keystroke feedback; the heavy
  // recalculation (geoScore/jsonLd) and propagation to the parent - which
  // re-renders the other, larger result tabs - is debounced so typing
  // doesn't run that work on every single character.
  const [draft, setDraft] = useState(data);
  const [syncedData, setSyncedData] = useState(data);
  const draftRef = useRef(data);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Stable per-slot React keys for the FAQ list, since `ProductFAQ` has no
  // `id` field to key on and the array index changes when items are removed.
  const [faqKeys, setFaqKeys] = useState<string[]>(() =>
    (data.faqs || []).map(() => `faq-${crypto.randomUUID()}`),
  );

  // Adjust local draft during render when the parent hands down a new
  // `data` reference (engine switch, re-evaluate result) - the React-recommended
  // alternative to a setState-in-effect sync, per this project's lint rule.
  if (data !== syncedData) {
    setSyncedData(data);
    setDraft(data);
    setFaqKeys((data.faqs || []).map(() => `faq-${crypto.randomUUID()}`));
  }

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
    };
  }, []);

  const flushCommit = (
    next: ExtractedProductData,
    options: { recalcScore?: boolean } = {},
  ) => {
    // Sync specifications with all block items for 100% schema consistency
    const allBlockItems = (next.blocks || []).flatMap((b) => b.items || []);
    next.specifications = allBlockItems.map((item) => ({
      key: item.key,
      value: item.value,
    }));
    next.hasStructuredData = next.blocks.length > 0 && allBlockItems.length > 0;

    if (options.recalcScore ?? true) {
      next.geoScore = calculateGeoScore(next);
    }
    next.jsonLd = generateProductJsonLd(next);
    onChange(next);
  };

  const updateData = (
    updater: (prev: ExtractedProductData) => ExtractedProductData,
    options: { recalcScore?: boolean; immediate?: boolean } = {},
  ) => {
    const next = updater(draftRef.current);
    draftRef.current = next;
    setDraft(next);

    if (commitTimerRef.current) clearTimeout(commitTimerRef.current);

    if (options.immediate) {
      flushCommit(next, options);
      return;
    }

    commitTimerRef.current = setTimeout(() => {
      flushCommit(draftRef.current, options);
    }, COMMIT_DEBOUNCE_MS);
  };

  const handleReevaluate = async () => {
    try {
      setIsReevaluating(true);
      const res = await internalApiFetch('/api/reevaluate', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productData: draftRef.current, provider }),
      });
      if (res.ok) {
        const json = await res.json();
        updateData(
          (prev) => ({
            ...prev,
            geoScore: json.geoScore || prev.geoScore,
            simulatedScenarios:
              json.simulatedScenarios || prev.simulatedScenarios,
            geoAudit: json.geoAudit || prev.geoAudit,
          }),
          { recalcScore: false, immediate: true },
        );
      }
    } catch (err) {
      console.error('Re-evaluation error:', err);
    } finally {
      setIsReevaluating(false);
    }
  };

  // 1. Basic info handlers
  const handleFieldChange = (
    field: 'title' | 'brand' | 'category' | 'summary',
    value: string,
  ) => {
    updateData((prev) => ({ ...prev, [field]: value }));
  };

  // 2. GEO Tag handlers
  const handleAddTag = () => {
    if (!newTagInput.trim()) return;
    const formatted = newTagInput.startsWith('#')
      ? newTagInput.trim()
      : `#${newTagInput.trim()}`;
    if (!draft.geoSearchTags?.includes(formatted)) {
      updateData(
        (prev) => ({
          ...prev,
          geoSearchTags: [...(prev.geoSearchTags || []), formatted],
        }),
        { immediate: true },
      );
    }
    setNewTagInput('');
  };

  const handleRemoveTag = (index: number) => {
    updateData(
      (prev) => ({
        ...prev,
        geoSearchTags: (prev.geoSearchTags || []).filter(
          (_, idx) => idx !== index,
        ),
      }),
      { immediate: true },
    );
  };

  // 3. Marketing Hook handlers
  const handleAddHook = () => {
    if (!newHookInput.trim()) return;
    updateData(
      (prev) => ({
        ...prev,
        marketingHooks: [...(prev.marketingHooks || []), newHookInput.trim()],
      }),
      { immediate: true },
    );
    setNewHookInput('');
  };

  const handleRemoveHook = (index: number) => {
    updateData(
      (prev) => ({
        ...prev,
        marketingHooks: (prev.marketingHooks || []).filter(
          (_, idx) => idx !== index,
        ),
      }),
      { immediate: true },
    );
  };

  // 4. Structured Blocks handlers
  const handleAddBlock = (type: 'table' | 'grid') => {
    const newBlock: GeoStructuredBlock = {
      id: crypto.randomUUID(),
      type,
      title: type === 'table' ? '추가 상세 스펙' : '추가 핵심 특장점',
      items: [{ key: '항목명', value: '내용을 입력하세요' }],
      recommendedPlacement: type === 'table' ? 'bottom_spec' : 'after_features',
      placementReason: '검색엔진 인덱싱 및 전환 최적화',
    };

    updateData(
      (prev) => ({
        ...prev,
        blocks: [...(prev.blocks || []), newBlock],
      }),
      { immediate: true },
    );
  };

  const handleUpdateBlockMeta = (
    blockIndex: number,
    field: keyof GeoStructuredBlock,
    value: string,
    options: { immediate?: boolean } = {},
  ) => {
    updateData(
      (prev) => {
        const blocks = [...(prev.blocks || [])];
        blocks[blockIndex] = { ...blocks[blockIndex], [field]: value };
        return { ...prev, blocks };
      },
      options,
    );
  };

  const handleRemoveBlock = (blockIndex: number) => {
    updateData(
      (prev) => ({
        ...prev,
        blocks: (prev.blocks || []).filter((_, idx) => idx !== blockIndex),
      }),
      { immediate: true },
    );
  };

  const handleAddBlockItem = (blockIndex: number) => {
    updateData(
      (prev) => {
        const blocks = [...(prev.blocks || [])];
        const targetBlock = blocks[blockIndex];
        if (!targetBlock) return prev;

        blocks[blockIndex] = {
          ...targetBlock,
          items: [...targetBlock.items, { key: '새 항목', value: '상세 내용' }],
        };
        return { ...prev, blocks };
      },
      { immediate: true },
    );
  };

  const handleUpdateBlockItem = (
    blockIndex: number,
    itemIndex: number,
    field: 'key' | 'value',
    value: string,
  ) => {
    updateData((prev) => {
      const blocks = [...(prev.blocks || [])];
      const targetBlock = blocks[blockIndex];
      if (!targetBlock) return prev;

      const items = [...targetBlock.items];
      items[itemIndex] = { ...items[itemIndex], [field]: value };
      blocks[blockIndex] = { ...targetBlock, items };
      return { ...prev, blocks };
    });
  };

  const handleRemoveBlockItem = (blockIndex: number, itemIndex: number) => {
    updateData(
      (prev) => {
        const blocks = [...(prev.blocks || [])];
        const targetBlock = blocks[blockIndex];
        if (!targetBlock) return prev;

        const items = targetBlock.items.filter((_, idx) => idx !== itemIndex);
        blocks[blockIndex] = { ...targetBlock, items };
        return { ...prev, blocks };
      },
      { immediate: true },
    );
  };

  // 5. FAQ handlers
  const handleAddFaq = () => {
    const newFaq: ProductFAQ = {
      question: '',
      answer: '',
    };
    setFaqKeys((prev) => [...prev, `faq-${crypto.randomUUID()}`]);
    updateData(
      (prev) => ({
        ...prev,
        faqs: [...(prev.faqs || []), newFaq],
      }),
      { immediate: true },
    );
  };

  const handleUpdateFaq = (
    index: number,
    field: keyof ProductFAQ,
    value: string,
  ) => {
    updateData((prev) => {
      const faqs = [...(prev.faqs || [])];
      faqs[index] = { ...faqs[index], [field]: value };
      return { ...prev, faqs };
    });
  };

  const handleRemoveFaq = (index: number) => {
    setFaqKeys((prev) => prev.filter((_, i) => i !== index));
    updateData(
      (prev) => ({
        ...prev,
        faqs: (prev.faqs || []).filter((_, idx) => idx !== index),
      }),
      { immediate: true },
    );
  };

  const blocks = draft.blocks || [];
  const faqs = draft.faqs || [];

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg p-5 sm:p-6 space-y-6">
      {/* Top Title Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-apple-sm bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <EditIcon size={16} />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 tracking-tight">
              추출 데이터 실시간 직접 편집기
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              데이터 수정 후 우측 [AI 인용 지수 재평가] 버튼을 누르면 점수와
              시뮬레이션이 갱신됩니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReevaluate}
            disabled={isReevaluating}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-apple-sm text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-98"
          >
            <SparklesIcon
              size={14}
              className={isReevaluating ? 'animate-spin' : ''}
            />
            <span>
              {isReevaluating ? '재평가 실행 중...' : 'AI 인용 지수 재평가'}
            </span>
          </button>
        </div>
      </div>

      {/* Fieldset to lock all inputs during re-evaluation */}
      <fieldset
        disabled={isReevaluating}
        className="space-y-6 border-none p-0 m-0 disabled:opacity-50 transition-opacity"
      >
        {/* 1. Basic Metadata */}
        <div className="space-y-4 bg-zinc-50 dark:bg-zinc-800/40 p-4 rounded-apple-sm border border-zinc-200/80 dark:border-zinc-800">
          <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
            <span>기본 메타데이터 (제목 &amp; 핵심 요약)</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="editor-title-input"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                제목 / 헤드라인 (Title / H1 태그)
              </label>
              <input
                id="editor-title-input"
                type="text"
                value={draft.title}
                onChange={(e) => handleFieldChange('title', e.target.value)}
                className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="editor-brand-input"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  브랜드 / 발행처
                </label>
                <input
                  id="editor-brand-input"
                  type="text"
                  value={draft.brand || ''}
                  onChange={(e) => handleFieldChange('brand', e.target.value)}
                  className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="editor-category-input"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  카테고리 / 분류
                </label>
                <input
                  id="editor-category-input"
                  type="text"
                  value={draft.category || ''}
                  onChange={(e) =>
                    handleFieldChange('category', e.target.value)
                  }
                  className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="editor-summary-input"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
            >
              상단 핵심 요약 (AI 인용 및 검색 스니펫)
            </label>
            <textarea
              id="editor-summary-input"
              rows={2}
              value={draft.summary}
              onChange={(e) => handleFieldChange('summary', e.target.value)}
              className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm p-2.5 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500 leading-relaxed font-sans"
            />
            <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1">
              <span className="text-blue-500 font-bold">💡 인용 팁:</span>
              <span>
                주관적 수식어 대신 추천 대상(&quot;민감성 피부&quot;)과 핵심
                정량 효능(&quot;120시간 보습&quot;)을 명시하면 AI 답변 채택률이
                극대화됩니다.
              </span>
            </p>
          </div>
        </div>

        {/* 2. GEO Search Intent Hashtags */}
        <div className="space-y-2.5 pt-1">
          <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
            <span className="text-blue-500">✦</span>
            <span>
              추출된 GEO 검색 인텐트 해시태그 ({draft.geoSearchTags?.length || 0}
              개)
            </span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            {(draft.geoSearchTags || []).map((tag, idx) => (
              <span
                key={`editor-tag-${tag}-${idx}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60 whitespace-nowrap shrink-0"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(idx)}
                  className="hover:text-red-500 cursor-pointer font-bold ml-0.5"
                >
                  &times;
                </button>
              </span>
            ))}

            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) =>
                  e.key === 'Enter' && (e.preventDefault(), handleAddTag())
                }
                placeholder="#새태그입력"
                aria-label="새 GEO 해시태그 입력"
                className="text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-full px-3 py-1 text-zinc-900 dark:text-zinc-100 w-28 focus:outline-hidden focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleAddTag}
                aria-label="해시태그 추가"
                className="p-1.5 bg-blue-600 text-white rounded-full hover:bg-blue-700 cursor-pointer shrink-0"
              >
                <PlusIcon size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* 3. Marketing Copy Hooks */}
        <div className="space-y-2.5 pt-1">
          <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
            발견된 마케팅 후킹 문구 ({draft.marketingHooks?.length || 0}개)
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            {(draft.marketingHooks || []).map((hook, idx) => (
              <span
                key={`editor-hook-${hook}-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 whitespace-nowrap shrink-0"
              >
                <span>{hook}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveHook(idx)}
                  aria-label={`마케팅 문구 삭제: ${hook}`}
                  className="hover:text-red-500 cursor-pointer font-bold ml-1"
                >
                  &times;
                </button>
              </span>
            ))}

            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newHookInput}
                onChange={(e) => setNewHookInput(e.target.value)}
                onKeyDown={(e) =>
                  e.key === 'Enter' && (e.preventDefault(), handleAddHook())
                }
                placeholder="문구 추가"
                aria-label="새 마케팅 문구 입력"
                className="text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-full px-3 py-1 text-zinc-900 dark:text-zinc-100 w-36 focus:outline-hidden focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleAddHook}
                aria-label="마케팅 문구 추가"
                className="p-1.5 bg-zinc-700 dark:bg-zinc-300 text-white dark:text-zinc-900 rounded-full hover:opacity-80 cursor-pointer shrink-0"
              >
                <PlusIcon size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* 4. GEO Structured Blocks */}
        <div className="space-y-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <TableIcon size={15} className="text-blue-500" />
                <span>구조화 결과 블록 편집기 (총 {blocks.length}개 블록)</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                블록의 제목, 테이블/그리드 타입, 권장 배치 위치, 각 행 항목을
                자유롭게 추가·수정할 수 있습니다.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddBlock('table')}
                className="flex items-center gap-1 px-3 py-1.5 rounded-apple-sm border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TableIcon size={13} className="text-blue-500" />
                <span>+ 스펙 표 추가</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddBlock('grid')}
                className="flex items-center gap-1 px-3 py-1.5 rounded-apple-sm border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 text-xs font-bold text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                <GridIcon size={13} className="text-indigo-500" />
                <span>+ 특장점 그리드 추가</span>
              </button>
            </div>
          </div>

          {/* Blocks List */}
          <div className="space-y-3.5">
            {blocks.map((block, bIdx) => (
              <div
                key={block.id || `editor-block-${bIdx}`}
                className="bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 p-4 space-y-3.5"
              >
                {/* Block Header Toolbar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-b border-zinc-200/60 dark:border-zinc-700/60 pb-3">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      #{bIdx + 1}
                    </span>
                    <input
                      type="text"
                      value={block.title}
                      onChange={(e) =>
                        handleUpdateBlockMeta(bIdx, 'title', e.target.value)
                      }
                      placeholder="블록 제목 입력"
                      aria-label={`블록 ${bIdx + 1} 제목`}
                      className="text-xs font-bold bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500 flex-1 max-w-sm"
                    />
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0">
                      {block.type === 'table' ? '스펙 테이블' : '특장점 그리드'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-xs text-zinc-500">
                      <CompassIcon size={13} />
                      <Select
                        value={block.recommendedPlacement}
                        onChange={(next) =>
                          handleUpdateBlockMeta(
                            bIdx,
                            'recommendedPlacement',
                            next,
                            { immediate: true },
                          )
                        }
                        options={PLACEMENT_OPTIONS}
                        ariaLabel={`블록 ${bIdx + 1} 배치 위치`}
                        triggerClassName="flex items-center gap-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm pl-2 pr-2 py-1 text-zinc-800 dark:text-zinc-200 focus:outline-hidden cursor-pointer whitespace-nowrap"
                        className="w-auto"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveBlock(bIdx)}
                      aria-label={`블록 ${bIdx + 1} 삭제`}
                      className="text-xs text-red-500 hover:text-red-600 font-semibold cursor-pointer"
                    >
                      삭제
                    </button>
                  </div>
                </div>

                {/* Items List in this block */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 dark:text-zinc-400 px-1">
                    <span>항목 목록 ({block.items?.length || 0}개)</span>
                    <button
                      type="button"
                      onClick={() => handleAddBlockItem(bIdx)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <PlusIcon size={12} />
                      <span>항목 추가</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {(block.items || []).map((item, itemIdx) => {
                      const isUnconfirmed =
                        item.value?.includes('[확인 필요') ||
                        item.key?.includes('[확인 필요');
                      return (
                        <div
                          key={`block-${bIdx}-item-${itemIdx}`}
                          className={`flex items-center gap-2 p-1.5 rounded-lg border transition-all ${
                            isUnconfirmed
                              ? 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/80'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80'
                          }`}
                        >
                          <input
                            type="text"
                            value={item.key}
                            onChange={(e) =>
                              handleUpdateBlockItem(
                                bIdx,
                                itemIdx,
                                'key',
                                e.target.value,
                              )
                            }
                            placeholder="스펙 항목명"
                            aria-label={`블록 ${bIdx + 1} 항목 ${itemIdx + 1} 키`}
                            className="w-1/3 text-xs bg-transparent border-0 border-r border-zinc-200 dark:border-zinc-700 px-2 py-1 text-zinc-800 dark:text-zinc-200 focus:outline-hidden"
                          />
                          <div className="flex-1 flex items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={item.value}
                              onChange={(e) =>
                                handleUpdateBlockItem(
                                  bIdx,
                                  itemIdx,
                                  'value',
                                  e.target.value,
                                )
                              }
                              placeholder="상세 수치 / 내용"
                              aria-label={`블록 ${bIdx + 1} 항목 ${itemIdx + 1} 값`}
                              className={`flex-1 text-xs bg-transparent border-0 px-2 py-1 focus:outline-hidden ${
                                isUnconfirmed
                                  ? 'text-amber-900 dark:text-amber-200 font-medium'
                                  : 'text-zinc-800 dark:text-zinc-200'
                              }`}
                            />
                            {isUnconfirmed && (
                              <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-800/80 text-amber-900 dark:text-amber-100 whitespace-nowrap shrink-0">
                                확인 필요
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveBlockItem(bIdx, itemIdx)}
                            aria-label={`블록 ${bIdx + 1} 항목 ${itemIdx + 1} 삭제`}
                            className="p-1 text-zinc-400 hover:text-red-500 rounded cursor-pointer shrink-0"
                          >
                            <TrashIcon size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5. FAQs */}
        <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
              자주 묻는 질문 (FAQ &bull; {faqs.length}개)
            </h3>
            <button
              type="button"
              onClick={handleAddFaq}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-800 dark:text-zinc-200 font-semibold cursor-pointer"
            >
              <PlusIcon size={12} />
              <span>새 FAQ 추가</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {faqs.map((faq, idx) => (
              <div
                key={faqKeys[idx]}
                className="p-3 bg-zinc-50 dark:bg-zinc-800/40 rounded-apple-sm border border-zinc-200 dark:border-zinc-800 space-y-2 relative"
              >
                <div className="flex items-center justify-between pr-6">
                  <span className="text-xs font-bold text-purple-600 dark:text-purple-400">
                    FAQ #{idx + 1}
                  </span>
                </div>
                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) =>
                    handleUpdateFaq(idx, 'question', e.target.value)
                  }
                  placeholder="질문 내용"
                  aria-label={`FAQ ${idx + 1} 질문`}
                  className="w-full text-xs font-semibold bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
                />
                <textarea
                  rows={2}
                  value={faq.answer}
                  onChange={(e) =>
                    handleUpdateFaq(idx, 'answer', e.target.value)
                  }
                  placeholder="답변 내용"
                  aria-label={`FAQ ${idx + 1} 답변`}
                  className="w-full text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg p-2 text-zinc-700 dark:text-zinc-300 focus:outline-hidden font-sans"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveFaq(idx)}
                  aria-label={`FAQ ${idx + 1} 삭제`}
                  className="absolute top-2.5 right-2.5 p-1 text-zinc-400 hover:text-red-500 cursor-pointer"
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </fieldset>
    </div>
  );
}
