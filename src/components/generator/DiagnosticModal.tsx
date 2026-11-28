'use client';

import { XIcon } from '@/components/ui/icons';
import {
  getDiagnosticBadgeStyle,
  getDiagnosticIcon,
} from '@/lib/diagnostic/diagnostic-helpers';
import { DiagnosticModalData } from '@/types/diagnostic';
import { useEffect } from 'react';

interface DiagnosticModalProps {
  diagnosticError: DiagnosticModalData | null;
  onClose: () => void;
}

export function DiagnosticModal({
  diagnosticError,
  onClose,
}: Readonly<DiagnosticModalProps>) {
  // Close diagnostic modal on ESC key
  useEffect(() => {
    if (!diagnosticError) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [diagnosticError, onClose]);

  // Lock background scroll while the dimmed backdrop is up; restore on close.
  // The scrolling element in this app is <html>, not <body>, so both must be locked.
  useEffect(() => {
    if (!diagnosticError) return;
    const html = document.documentElement;
    const originalHtmlOverflow = html.style.overflow;
    const originalBodyOverflow = document.body.style.overflow;
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = originalHtmlOverflow;
      document.body.style.overflow = originalBodyOverflow;
    };
  }, [diagnosticError]);

  if (!diagnosticError) return null;

  return (
    <dialog
      open
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs w-full h-full max-w-none max-h-none border-0 animate-in fade-in duration-200"
      aria-labelledby="diagnostic-modal-title"
    >
      {/* Backdrop Button for Accessible Dismissal */}
      <button
        type="button"
        aria-label="배경 클릭하여 닫기"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-transparent cursor-default -z-10 focus:outline-hidden"
        tabIndex={-1}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 max-w-lg w-full flex flex-col max-h-[85vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 shrink-0">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-apple-sm flex items-center justify-center shrink-0 font-bold text-base ${getDiagnosticBadgeStyle(
                diagnosticError.type,
                diagnosticError.title,
              )}`}
            >
              {getDiagnosticIcon(diagnosticError.type, diagnosticError.title)}
            </div>
            <div>
              <h3
                id="diagnostic-modal-title"
                className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
              >
                {diagnosticError.title}
              </h3>
              {diagnosticError.subtitle && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {diagnosticError.subtitle}
                </p>
              )}
            </div>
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

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 geo-custom-scroll flex-1">
          {/* Error Reason Message */}
          <div className="p-3.5 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-apple-sm space-y-1.5 text-xs text-zinc-800 dark:text-zinc-200">
            <span className="font-bold text-zinc-900 dark:text-zinc-100 block">
              발생 사유 및 상태:
            </span>
            <p className="whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">
              {diagnosticError.message}
            </p>
          </div>

          {/* Solution Box */}
          {diagnosticError.solution && (
            <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 rounded-apple-sm space-y-1 text-xs text-blue-900 dark:text-blue-200">
              <span className="font-bold flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                💡 권장 해결 방법:
              </span>
              <p className="whitespace-pre-line leading-relaxed">
                {diagnosticError.solution}
              </p>
            </div>
          )}

          {/* Technical Detail (if present) */}
          {diagnosticError.technicalDetail &&
            diagnosticError.technicalDetail !== diagnosticError.message && (
              <div className="text-[11px] text-zinc-400 font-mono bg-zinc-100 dark:bg-black/40 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 max-h-28 overflow-y-auto break-all">
                상세 로그: {diagnosticError.technicalDetail}
              </div>
            )}
        </div>

        {/* Fixed Footer */}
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
