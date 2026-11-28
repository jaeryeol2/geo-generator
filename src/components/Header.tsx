'use client';

import { internalApiFetch } from '@/lib/http/api-fetch';
import type { SessionSummary } from '@/types/auth';
import { VLMProviderConfig, VLMProviderId } from '@/types/product';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { GeoPrinciplesModal } from './generator/GeoPrinciplesModal';
import {
  AiProviderIcon,
  BotIcon,
  CheckIcon,
  HelpCircleIcon,
  Loader2Icon,
  LogOutIcon,
  GeoLogo,
  UserPlusIcon,
} from './ui/icons';

interface HeaderProps {
  config: VLMProviderConfig;
  onConfigChange: (newConfig: VLMProviderConfig) => void;
  isProcessing?: boolean;
  /** True while EITHER mode panel (diagnose/optimize) is generating, not just
   * the currently visible one - gates admin nav/logout, which must stay
   * blocked even if the in-flight generation is happening in a hidden tab. */
  isAnyModeProcessing?: boolean;
  availableProviders?: Record<VLMProviderId, boolean>;
  session?: SessionSummary | null;
}

interface ProviderOption {
  id: VLMProviderId;
  label: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openai', label: 'OpenAI ChatGPT' },
  { id: 'claude', label: 'Anthropic Claude' },
  { id: 'ollama', label: 'Local Ollama' },
];

function getHeaderButtonClass(isProcessing: boolean, isOpen: boolean): string {
  if (isProcessing) {
    return 'bg-zinc-100/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 opacity-60 cursor-not-allowed';
  }
  if (isOpen) {
    return 'bg-white dark:bg-zinc-800 border-blue-500 ring-2 ring-blue-500/20 cursor-pointer';
  }
  return 'bg-zinc-100/90 dark:bg-zinc-800/80 border-zinc-200/90 dark:border-zinc-700/80 hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer';
}

function getAdminLinkClass(isDisabled: boolean): string {
  // No pointer-events-none here: that suppresses hover/cursor entirely (the
  // browser hit-tests straight through to whatever's behind it), so the
  // cursor-not-allowed feedback below would never actually show. Navigation
  // is blocked via onClick instead - see the Link's onClick in Header below.
  if (isDisabled) {
    return 'cursor-not-allowed opacity-40 border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400';
  }
  return 'border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-500';
}

function getProviderItemClass(
  isAvailable: boolean,
  isSelected: boolean,
): string {
  if (!isAvailable) {
    return 'opacity-40 cursor-not-allowed bg-zinc-50/50 dark:bg-zinc-800/20';
  }
  if (isSelected) {
    return 'bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-blue-900 dark:text-blue-100 cursor-default';
  }
  return 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 cursor-pointer border border-transparent';
}

export function Header({
  config,
  onConfigChange,
  isProcessing = false,
  isAnyModeProcessing = false,
  availableProviders,
  session,
}: Readonly<HeaderProps>) {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isPrinciplesOpen, setIsPrinciplesOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isAdmin = session?.role === 'ADMIN' || session?.role === 'SUPER_ADMIN';

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await internalApiFetch('/api/auth/logout', { method: 'post' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  const handleLogoClick = () => {
    if (pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    router.push('/');
  };

  const activeOption =
    PROVIDER_OPTIONS.find((opt) => opt.id === config.providerId) ||
    PROVIDER_OPTIONS[0];

  // Outside click & ESC key handler
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (id: VLMProviderId, isAvailable: boolean) => {
    if (!isAvailable || isProcessing) return;
    onConfigChange({ providerId: id });
    setIsOpen(false);
  };

  const buttonStatusClass = getHeaderButtonClass(isProcessing, isOpen);

  return (
    <>
      <header className="w-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-200/80 dark:border-zinc-800 sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center gap-3 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0B1B3D] via-[#102A56] to-[#1D4ED8] p-1.5 flex items-center justify-center shadow-sm border border-blue-900/20 shrink-0">
              <GeoLogo size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <div className="flex items-baseline tracking-tight">
                  <span className="font-black text-lg text-slate-900 dark:text-white">
                    GEO
                  </span>
                  <span className="font-black text-lg text-blue-600 dark:text-blue-400 ml-1">
                    GENERATOR
                  </span>
                </div>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block text-left">
                이미지 상세페이지를 AI가 읽는 텍스트로
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {/* GEO 인용 원칙 안내 모달 트리거 */}
            <button
              type="button"
              onClick={() => setIsPrinciplesOpen(true)}
              aria-label="GEO 인용 원칙 보기"
              title="GEO 인용 원칙 보기"
              className="w-9 h-9 flex items-center justify-center rounded-apple-sm border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-500 transition-colors active:scale-95 cursor-pointer shrink-0"
            >
              <HelpCircleIcon size={16} />
            </button>

            {/* Custom Clean AI Engine Selector Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setIsOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                className={`flex items-center gap-2 rounded-pill px-3.5 py-1.5 transition-all border text-left ${buttonStatusClass}`}
              >
                {isProcessing ? (
                  <Loader2Icon
                    size={16}
                    className="text-blue-600 dark:text-blue-400 animate-spin shrink-0"
                  />
                ) : (
                  <BotIcon
                    size={16}
                    className="text-blue-600 dark:text-blue-400 shrink-0"
                  />
                )}

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-bold text-zinc-600 dark:text-zinc-400 hidden md:inline whitespace-nowrap">
                    {isProcessing ? 'AI 분석중:' : 'AI 엔진:'}
                  </span>
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <AiProviderIcon
                      providerId={activeOption.id}
                      size={15}
                      className="shrink-0"
                    />
                    <span>{activeOption.label}</span>
                  </span>
                </div>

                {/* Caret icon */}
                <svg
                  className={`w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 transition-transform duration-200 shrink-0 ${
                    isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {/* Dropdown Menu Popover */}
              {isOpen && !isProcessing && (
                <div className="absolute right-0 top-full mt-2 w-56 p-1 bg-white dark:bg-zinc-900 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 z-50 animate-in fade-in-0 zoom-in-95 duration-150 backdrop-blur-md">
                  <div className="px-2.5 py-1.5 border-b border-zinc-100 dark:border-zinc-800 mb-1">
                    <div className="text-[11px] font-extrabold text-zinc-400 uppercase tracking-wider">
                      AI 엔진 선택
                    </div>
                  </div>

                  <div className="space-y-0.5" role="listbox">
                    {PROVIDER_OPTIONS.map((opt) => {
                      const isSelected = opt.id === config.providerId;
                      const isAvailable = availableProviders
                        ? Boolean(availableProviders[opt.id])
                        : true;
                      const itemClass = getProviderItemClass(
                        isAvailable,
                        isSelected,
                      );

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={!isAvailable}
                          onClick={() => handleSelect(opt.id, isAvailable)}
                          className={`w-full px-2.5 py-2 rounded-apple-sm text-left transition-all flex items-center justify-between gap-2 ${itemClass}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="shrink-0 flex items-center justify-center">
                              <AiProviderIcon providerId={opt.id} size={16} />
                            </span>
                            <span className="text-xs font-bold truncate">
                              {opt.label}
                            </span>
                            {!isAvailable && (
                              <span className="text-[11px] font-bold px-1.5 py-0.2 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400 shrink-0">
                                미설정
                              </span>
                            )}
                          </div>

                          {isSelected && (
                            <div className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                              <CheckIcon size={10} strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {session && (
              <>
                {isAdmin && (
                  <Link
                    href="/admin/users"
                    onClick={(e) => {
                      if (isAnyModeProcessing) e.preventDefault();
                    }}
                    aria-label="계정 생성"
                    aria-disabled={isAnyModeProcessing}
                    tabIndex={isAnyModeProcessing ? -1 : undefined}
                    title={
                      isAnyModeProcessing
                        ? '생성 중에는 이동할 수 없습니다'
                        : '계정 생성'
                    }
                    className={`w-9 h-9 flex items-center justify-center rounded-apple-sm border transition-colors active:scale-95 shrink-0 ${getAdminLinkClass(isAnyModeProcessing)}`}
                  >
                    <UserPlusIcon size={16} />
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut || isAnyModeProcessing}
                  aria-label="로그아웃"
                  title={
                    isAnyModeProcessing
                      ? '생성 중에는 로그아웃할 수 없습니다'
                      : '로그아웃'
                  }
                  className="w-9 h-9 flex items-center justify-center rounded-apple-sm border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-400 dark:hover:border-red-500 transition-colors active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                >
                  <LogOutIcon size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <GeoPrinciplesModal
        isOpen={isPrinciplesOpen}
        onClose={() => setIsPrinciplesOpen(false)}
      />
    </>
  );
}
