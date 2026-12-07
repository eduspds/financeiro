'use client';

import { BookOpen, Plus } from 'lucide-react';
import {
  getScheduleVisualTone,
  WEEKDAY_SHORT_LABELS,
  type CalendarDayCell,
  type ScheduleVisualTone,
} from '@/lib/calendar';
import { formatCurrency, formatShortDateBr } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface WeekViewProps {
  days: CalendarDayCell[];
  selectedDate: string;
  schedules: MonthlyScheduleItem[];
  canEdit: boolean;
  onSelectSchedule: (item: MonthlyScheduleItem) => void;
  onSelectDay: (isoDate: string) => void;
  onCreateAtDay?: (dueDay: number, isoDate: string) => void;
}

const CARD_TONE_CLASSES: Record<ScheduleVisualTone, string> = {
  PAID: 'border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100/70',
  OVERDUE: 'border-rose-200 bg-rose-50 text-rose-950 hover:bg-rose-100',
  DUE_SOON:
    'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100',
  UPCOMING: 'border-sky-200 bg-sky-50/70 text-slate-900 hover:bg-sky-100/80',
  SKIPPED: 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200',
};

const TONE_STATUS_LABEL: Record<ScheduleVisualTone, string> = {
  PAID: 'Pago',
  OVERDUE: 'Atrasada',
  DUE_SOON: 'Atenção',
  UPCOMING: 'Pendente',
  SKIPPED: 'Ignorado',
};

export function WeekView({
  days,
  selectedDate,
  schedules,
  canEdit,
  onSelectSchedule,
  onSelectDay,
  onCreateAtDay,
}: WeekViewProps) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
      {days.map((cell) => {
        const daySchedules = schedules.filter(
          (item) => item.effectiveDueDate === cell.isoDate,
        );
        const isSelected = cell.isoDate === selectedDate;

        return (
          <div
            key={cell.isoDate}
            onClick={() => onSelectDay(cell.isoDate)}
            className={`flex min-h-44 flex-col rounded-2xl border bg-white p-3 shadow-xs transition ${
              cell.isToday
                ? 'border-emerald-400 ring-1 ring-emerald-400/50'
                : isSelected
                  ? 'border-slate-400'
                  : 'border-slate-200'
            } ${cell.isWeekend ? 'bg-slate-50/60' : ''}`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase text-slate-500">
                  {WEEKDAY_SHORT_LABELS[cell.dayOfWeek]}
                </span>
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    cell.isToday
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-900'
                  }`}
                >
                  {String(cell.day).padStart(2, '0')}
                </span>
                {cell.isToday && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    Hoje
                  </span>
                )}
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDay(cell.isoDate);
                    onCreateAtDay?.(cell.day, cell.isoDate);
                  }}
                  title={`Adicionar conta no dia ${cell.day}`}
                  aria-label={`Adicionar conta no dia ${cell.day}`}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            {daySchedules.length === 0 ? (
              <p className="my-auto text-center text-xs text-slate-400">
                Sem vencimentos
              </p>
            ) : (
              <div className="space-y-2">
                {daySchedules.map((item) => {
                  const tone = getScheduleVisualTone(item);
                  const amount = item.paidAmount ?? item.estimatedAmount;

                  return (
                    <button
                      key={`${item.id}-${item.referenceYear}-${item.referenceMonth}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDay(cell.isoDate);
                        onSelectSchedule(item);
                      }}
                      className={`w-full space-y-1.5 rounded-xl border p-2.5 text-left transition ${CARD_TONE_CLASSES[tone]}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {TONE_STATUS_LABEL[tone]}
                        </span>
                        {item.manual && (
                          <BookOpen className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        )}
                      </div>

                      <p
                        className={`text-sm font-bold leading-snug ${
                          tone === 'PAID'
                            ? 'line-through decoration-emerald-700/60'
                            : ''
                        }`}
                      >
                        {item.title}
                      </p>

                      {amount && (
                        <p className="text-xs font-bold">
                          {formatCurrency(amount)}
                        </p>
                      )}

                      {item.wasAdjusted && (
                        <p className="text-[11px] font-medium text-sky-800">
                          Ajustado (orig. {formatShortDateBr(item.nominalDueDate)})
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
