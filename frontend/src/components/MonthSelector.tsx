'use client';

import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import { formatMonthYearLabel } from '@/lib/format';

export function MonthSelector() {
  const { selectedYear, selectedMonth, goToPreviousMonth, goToNextMonth } =
    useAuthSpace();

  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
      <button
        type="button"
        onClick={goToPreviousMonth}
        aria-label="Mês anterior"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <div className="flex min-w-44 items-center justify-center gap-2 px-2 text-sm font-semibold text-slate-800 sm:text-base">
        <Calendar className="h-4 w-4 text-emerald-600" />
        <span>{formatMonthYearLabel(selectedYear, selectedMonth)}</span>
      </div>

      <button
        type="button"
        onClick={goToNextMonth}
        aria-label="Próximo mês"
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
