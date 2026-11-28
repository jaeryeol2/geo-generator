'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from './icons';

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const pad2 = (n: number): string => String(n).padStart(2, '0');

const formatISODate = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Parses a 'YYYY-MM-DD' string as a *local* calendar date (never UTC) so the
 * displayed day never shifts by a timezone offset. Returns null for '' or an
 * unparsable value. */
const parseISODate = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return Number.isNaN(date.getTime()) ? null : date;
};

const isSameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const addMonths = (date: Date, delta: number): Date =>
  new Date(date.getFullYear(), date.getMonth() + delta, 1);

/** Builds the 6x7 (42-cell) grid for a given month, including the trailing
 * days of the previous/next month needed to fill complete weeks. */
const buildMonthGrid = (year: number, month: number): Date[] => {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = new Date(year, month, 1 - firstOfMonth.getDay());
  const cells: Date[] = new Array(42);
  for (let i = 0; i < 42; i++) {
    cells[i] = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i,
    );
  }
  return cells;
};

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
}

/**
 * Custom calendar date picker replacing the native `<input type="date">` -
 * value/onChange keep the same 'YYYY-MM-DD' string contract as the native
 * input it replaces, so callers didn't need to change their state shape.
 */
export function DatePicker({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder = '날짜 선택',
  className,
}: Readonly<DatePickerProps>) {
  const selectedDate = parseISODate(value);
  const today = new Date();
  const [isOpen, setIsOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => selectedDate ?? today);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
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

  const grid = buildMonthGrid(viewDate.getFullYear(), viewDate.getMonth());

  const handleToggle = () => {
    if (!isOpen) {
      // Re-sync the visible month to the current value each time the
      // popup opens - a plain event handler, not the effect above, so this
      // setState is a direct response to a user action, not a render sync.
      setViewDate(selectedDate ?? today);
    }
    setIsOpen(!isOpen);
  };

  const handlePick = (day: Date) => {
    onChange(formatISODate(day));
    setIsOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative ${className || ''}`}>
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className="w-full flex items-center justify-between gap-2 text-sm bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-apple-sm px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-blue-500 cursor-pointer"
      >
        <span
          className={
            selectedDate
              ? 'truncate'
              : 'truncate text-zinc-400 dark:text-zinc-500'
          }
        >
          {selectedDate ? formatISODate(selectedDate) : placeholder}
        </span>
        <CalendarIcon
          size={14}
          className="text-zinc-400 dark:text-zinc-500 shrink-0"
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-64 p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-apple-lg animate-in fade-in-0 zoom-in-95 duration-150">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              aria-label="이전 달"
              onClick={() => setViewDate((prev) => addMonths(prev, -1))}
              className="w-7 h-7 flex items-center justify-center rounded-apple-sm text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-95 cursor-pointer"
            >
              <ChevronLeftIcon size={16} />
            </button>
            <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {viewDate.getFullYear()}년 {viewDate.getMonth() + 1}월
            </span>
            <button
              type="button"
              aria-label="다음 달"
              onClick={() => setViewDate((prev) => addMonths(prev, 1))}
              className="w-7 h-7 flex items-center justify-center rounded-apple-sm text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-95 cursor-pointer"
            >
              <ChevronRightIcon size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {WEEKDAY_LABELS.map((label) => (
              <span
                key={label}
                className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 text-center py-1"
              >
                {label}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {grid.map((day) => {
              const isCurrentMonth = day.getMonth() === viewDate.getMonth();
              const isToday = isSameDay(day, today);
              const isSelected = selectedDate
                ? isSameDay(day, selectedDate)
                : false;

              let dayClass =
                'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800';
              if (!isCurrentMonth) {
                dayClass = 'text-zinc-300 dark:text-zinc-700';
              }
              if (isSelected) {
                dayClass = 'bg-blue-600 text-white font-bold hover:bg-blue-700';
              }

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => handlePick(day)}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  className={`h-8 w-8 flex items-center justify-center text-xs rounded-full transition-colors cursor-pointer active:scale-95 ${dayClass} ${
                    isToday && !isSelected
                      ? 'ring-1 ring-blue-400 ring-inset'
                      : ''
                  }`}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
              }}
              className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              지우기
            </button>
            <button
              type="button"
              onClick={() => handlePick(today)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              오늘
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
