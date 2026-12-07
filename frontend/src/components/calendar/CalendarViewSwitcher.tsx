'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarViewMode } from '@/lib/calendar';

interface CalendarViewSwitcherProps {
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  heading: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

const VIEW_OPTIONS: Array<{ mode: CalendarViewMode; label: string }> = [
  { mode: 'MONTH', label: 'Mês' },
  { mode: 'WEEK', label: 'Semana' },
  { mode: 'DAY', label: 'Dia' },
];

export function CalendarViewSwitcher({
  viewMode,
  onChangeViewMode,
  heading,
  onPrev,
  onNext,
  onToday,
}: CalendarViewSwitcherProps) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:px-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToday}
          className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          Hoje
        </button>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Período anterior"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Próximo período"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <h2 className="px-1 text-base font-bold text-slate-900 sm:text-lg">
          {heading}
        </h2>
      </div>

      <div
        role="tablist"
        aria-label="Modo de visualização do calendário"
        className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-100 p-1 sm:self-auto"
      >
        {VIEW_OPTIONS.map((option) => {
          const isSelected = viewMode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onChangeViewMode(option.mode)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                isSelected
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
