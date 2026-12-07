'use client';

import { AlertTriangle, BookOpen, Clock } from 'lucide-react';
import type { ManualModalData } from '@/components/ManualModal';
import {
  formatCurrency,
  formatShortDateBr,
  getDueAlertKind,
} from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface DueAlertsBannerProps {
  schedules: MonthlyScheduleItem[];
  onOpenManual: (manual: ManualModalData) => void;
}

export function DueAlertsBanner({
  schedules,
  onOpenManual,
}: DueAlertsBannerProps) {
  const alerts = schedules
    .map((item) => ({
      item,
      kind: getDueAlertKind(item.effectiveDueDate, item.status),
    }))
    .filter(
      (
        entry,
      ): entry is {
        item: MonthlyScheduleItem;
        kind: 'OVERDUE' | 'TODAY' | 'UPCOMING';
      } => entry.kind !== null,
    );

  if (alerts.length === 0) {
    return null;
  }

  const hasOverdue = alerts.some((entry) => entry.kind === 'OVERDUE');

  return (
    <section
      aria-label="Alertas de vencimento"
      className={`rounded-2xl border p-4 sm:p-5 ${
        hasOverdue
          ? 'border-rose-200 bg-rose-50/90'
          : 'border-amber-200 bg-amber-50/90'
      }`}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            hasOverdue
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {hasOverdue ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <Clock className="h-5 w-5" />
          )}
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {alerts.length === 1
              ? '1 conta precisa da sua atenção'
              : `${alerts.length} contas precisam da sua atenção`}
          </h2>
          <p className="text-sm text-slate-600">
            Contas atrasadas, vencendo hoje ou nos próximos 3 dias.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {alerts.map(({ item, kind }) => {
          const badge =
            kind === 'OVERDUE'
              ? {
                  label: 'Atrasada',
                  classes: 'bg-rose-100 text-rose-800 border-rose-200',
                }
              : kind === 'TODAY'
                ? {
                    label: 'Vence hoje',
                    classes: 'bg-amber-100 text-amber-900 border-amber-200',
                  }
                : {
                    label: 'Vence em breve',
                    classes: 'bg-sky-100 text-sky-800 border-sky-200',
                  };

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-white/80 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {item.title}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  Vencimento em{' '}
                  <strong className="text-slate-800">
                    {formatShortDateBr(item.effectiveDueDate)}
                  </strong>
                  {item.wasAdjusted && (
                    <span className="ml-1.5 text-xs text-slate-500">
                      (ajustado de {formatShortDateBr(item.nominalDueDate)})
                    </span>
                  )}
                  {item.estimatedAmount && (
                    <span className="ml-2 font-semibold text-slate-800">
                      • {formatCurrency(item.estimatedAmount)}
                    </span>
                  )}
                </p>
              </div>

              {item.manual && (
                <button
                  type="button"
                  onClick={() => onOpenManual(item.manual!)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <BookOpen className="h-4 w-4" />
                  Como pagar
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
