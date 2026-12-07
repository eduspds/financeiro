'use client';

import { Plus } from 'lucide-react';
import {
  buildMonthGridDays,
  getOriginalDayNumber,
  getScheduleVisualTone,
  WEEKDAY_SHORT_LABELS,
  type ScheduleVisualTone,
} from '@/lib/calendar';
import { formatCurrency } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface MonthGridProps {
  year: number;
  month: number;
  selectedDate: string;
  schedules: MonthlyScheduleItem[];
  canEdit: boolean;
  onSelectSchedule: (item: MonthlyScheduleItem) => void;
  onSelectDay: (isoDate: string) => void;
  onCreateAtDay?: (dueDay: number, isoDate: string) => void;
}

const CHIP_TONE_CLASSES: Record<ScheduleVisualTone, string> = {
  PAID: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
  OVERDUE: 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100',
  DUE_SOON:
    'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100',
  UPCOMING: 'border-sky-200 bg-sky-50/90 text-slate-800 hover:bg-sky-100',
  SKIPPED: 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200',
};

export function MonthGrid({
  year,
  month,
  selectedDate,
  schedules,
  canEdit,
  onSelectSchedule,
  onSelectDay,
  onCreateAtDay,
}: MonthGridProps) {
  const days = buildMonthGridDays(year, month);

  const schedulesByDate = new Map<string, MonthlyScheduleItem[]>();
  for (const item of schedules) {
    const existing = schedulesByDate.get(item.effectiveDueDate);
    if (existing) {
      existing.push(item);
    } else {
      schedulesByDate.set(item.effectiveDueDate, [item]);
    }
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="min-w-[700px]">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAY_SHORT_LABELS.map((label, index) => (
            <div
              key={label}
              className={`py-2.5 text-center text-xs font-bold uppercase tracking-wide ${
                index === 0 || index === 6
                  ? 'text-slate-500'
                  : 'text-slate-700'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
          {days.map((cell) => {
            const daySchedules = schedulesByDate.get(cell.isoDate) ?? [];
            const isSelected = cell.isoDate === selectedDate;

            return (
              <div
                key={cell.isoDate}
                onClick={() => {
                  onSelectDay(cell.isoDate);
                  if (canEdit && cell.isCurrentMonth) {
                    onCreateAtDay?.(cell.day, cell.isoDate);
                  }
                }}
                className={`group relative flex min-h-28 flex-col gap-1.5 p-2 transition sm:min-h-32 ${
                  !cell.isCurrentMonth
                    ? 'bg-slate-50/70 opacity-55'
                    : cell.isWeekend
                      ? 'bg-slate-50/60'
                      : 'bg-white'
                } ${
                  canEdit && cell.isCurrentMonth
                    ? 'cursor-pointer hover:bg-emerald-50/25'
                    : 'cursor-pointer'
                } ${
                  cell.isToday
                    ? 'ring-2 ring-inset ring-emerald-500/60'
                    : isSelected
                      ? 'ring-2 ring-inset ring-slate-300'
                      : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      cell.isToday
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : cell.isCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                    }`}
                  >
                    {String(cell.day).padStart(2, '0')}
                  </span>

                  {canEdit && cell.isCurrentMonth && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateAtDay?.(cell.day, cell.isoDate);
                      }}
                      title={`Adicionar conta no dia ${cell.day}`}
                      aria-label={`Adicionar conta no dia ${cell.day}`}
                      className="rounded-md p-1 text-slate-400 opacity-0 transition hover:bg-emerald-100 hover:text-emerald-800 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1">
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
                        className={`block w-full rounded-lg border px-2 py-1 text-left text-xs transition ${CHIP_TONE_CLASSES[tone]}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`truncate font-semibold ${
                              tone === 'PAID'
                                ? 'line-through decoration-emerald-700/60'
                                : ''
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.wasAdjusted && (
                            <span className="shrink-0 rounded bg-white/80 px-1 py-0.2 text-[10px] font-semibold text-sky-800">
                              orig. {getOriginalDayNumber(item.nominalDueDate)}
                            </span>
                          )}
                        </div>
                        {amount && (
                          <span className="block truncate text-[11px] font-medium opacity-85">
                            {formatCurrency(amount)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
