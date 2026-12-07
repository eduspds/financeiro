'use client';

import {
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import {
  getScheduleVisualTone,
  parseIsoDate,
  type ScheduleVisualTone,
} from '@/lib/calendar';
import { formatCurrency, formatShortDateBr } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface DayViewProps {
  isoDate: string;
  schedules: MonthlyScheduleItem[];
  canEdit: boolean;
  updatingId: string | null;
  onSelectSchedule: (item: MonthlyScheduleItem) => void;
  onTogglePaid: (item: MonthlyScheduleItem) => void;
  onCreateAtDay?: (dueDay: number, isoDate: string) => void;
}

const BADGE_CLASSES: Record<ScheduleVisualTone, string> = {
  PAID: 'bg-emerald-100 text-emerald-800',
  OVERDUE: 'bg-rose-100 text-rose-800',
  DUE_SOON: 'bg-amber-100 text-amber-900',
  UPCOMING: 'bg-sky-100 text-sky-800',
  SKIPPED: 'bg-slate-200 text-slate-700',
};

const BADGE_LABEL: Record<ScheduleVisualTone, string> = {
  PAID: 'Pago',
  OVERDUE: 'Atrasada',
  DUE_SOON: 'Vence em breve',
  UPCOMING: 'Pendente',
  SKIPPED: 'Ignorado',
};

export function DayView({
  isoDate,
  schedules,
  canEdit,
  updatingId,
  onSelectSchedule,
  onTogglePaid,
  onCreateAtDay,
}: DayViewProps) {
  const { day } = parseIsoDate(isoDate);
  const daySchedules = schedules.filter(
    (item) => item.effectiveDueDate === isoDate,
  );

  const totalDay = daySchedules.reduce((sum, item) => {
    const val = Number(item.paidAmount ?? item.estimatedAmount ?? 0);
    return Number.isFinite(val) ? sum + val : sum;
  }, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:px-6">
        <div>
          <p className="text-sm font-semibold text-slate-600">
            Resumo do dia {formatShortDateBr(isoDate, true)}
          </p>
          <p className="mt-0.5 text-lg font-bold text-slate-900">
            {daySchedules.length === 0
              ? 'Nenhuma conta agendada'
              : `${daySchedules.length} ${
                  daySchedules.length === 1 ? 'conta' : 'contas'
                } • ${formatCurrency(totalDay)}`}
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => onCreateAtDay?.(day, isoDate)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Nova conta no dia {String(day).padStart(2, '0')}
          </button>
        )}
      </div>

      {daySchedules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CalendarCheck2 className="mx-auto mb-3 h-9 w-9 text-slate-400" />
          <p className="text-base font-semibold text-slate-800">
            Dia livre de vencimentos
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Não há contas com vencimento efetivo em{' '}
            {formatShortDateBr(isoDate, true)}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {daySchedules.map((item) => {
            const tone = getScheduleVisualTone(item);
            const isPaid = item.status === 'PAID';
            const isBusy = updatingId === item.id;
            const amount = item.paidAmount ?? item.estimatedAmount;

            return (
              <div
                key={`${item.id}-${item.referenceYear}-${item.referenceMonth}`}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${BADGE_CLASSES[tone]}`}
                    >
                      {BADGE_LABEL[tone]}
                    </span>
                    <h3
                      className={`text-lg font-bold ${
                        isPaid
                          ? 'text-slate-500 line-through decoration-slate-400'
                          : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                    {amount && (
                      <strong className="text-base text-slate-900">
                        {formatCurrency(amount)}
                      </strong>
                    )}
                    {item.wasAdjusted && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">
                        Ajustado de {formatShortDateBr(item.nominalDueDate)}{' '}
                        para dia útil
                      </span>
                    )}
                    {item.category && <span>• {item.category.name}</span>}
                    {item.account && <span>• {item.account.name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectSchedule(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
                  >
                    <BookOpen className="h-4 w-4 text-emerald-700" />
                    {item.manual ? 'Detalhes e passo a passo' : 'Ver detalhes'}
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onTogglePaid(item)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                        isPaid
                          ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isBusy
                        ? 'Salvando...'
                        : isPaid
                          ? 'Desfazer'
                          : 'Marcar pago'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
