'use client';

import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { ManualModalData } from '@/components/ManualModal';
import { formatCurrency, formatShortDateBr } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface ScheduleListProps {
  schedules: MonthlyScheduleItem[];
  canEdit: boolean;
  updatingId: string | null;
  onTogglePaid: (item: MonthlyScheduleItem) => void;
  onOpenManual: (manual: ManualModalData) => void;
  onEdit?: (item: MonthlyScheduleItem) => void;
  onDelete?: (item: MonthlyScheduleItem) => void;
}

export function ScheduleList({
  schedules,
  canEdit,
  updatingId,
  onTogglePaid,
  onOpenManual,
  onEdit,
  onDelete,
}: ScheduleListProps) {
  if (schedules.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <CalendarClock className="mx-auto mb-3 h-8 w-8 text-slate-400" />
        <p className="text-base font-semibold text-slate-800">
          Nenhuma conta cadastrada na agenda deste mês
        </p>
        <p className="mt-1 text-sm text-slate-500">
          As contas recorrentes cadastradas neste espaço aparecem aqui com o
          vencimento ajustado para dia útil.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {schedules.map((item) => {
        const isPaid = item.status === 'PAID';
        const isSkipped = item.status === 'SKIPPED';
        const isBusy = updatingId === item.id;
        const displayAmount = item.paidAmount ?? item.estimatedAmount;

        return (
          <div
            key={item.id}
            className={`flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-6 ${
              isPaid ? 'bg-emerald-50/35' : ''
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isPaid
                      ? 'bg-emerald-100 text-emerald-800'
                      : isSkipped
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {isPaid ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  {isPaid ? 'Pago' : isSkipped ? 'Ignorado' : 'Pendente'}
                </span>

                <h3
                  className={`text-base font-bold ${
                    isPaid
                      ? 'text-slate-600 line-through decoration-slate-400'
                      : 'text-slate-900'
                  }`}
                >
                  {item.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                <span>
                  Vence em{' '}
                  <strong className="text-slate-800">
                    {formatShortDateBr(item.effectiveDueDate)}
                  </strong>
                </span>

                {item.wasAdjusted && (
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">
                    Ajustado para dia útil (original{' '}
                    {formatShortDateBr(item.nominalDueDate)})
                  </span>
                )}

                {item.category && (
                  <span className="text-slate-500">
                    • {item.category.name}
                  </span>
                )}

                {item.account && (
                  <span className="text-slate-500">• {item.account.name}</span>
                )}
              </div>

              {item.notes && (
                <p className="text-xs text-slate-500">{item.notes}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
              {displayAmount && (
                <span className="mr-1 text-base font-bold text-slate-900">
                  {formatCurrency(displayAmount)}
                </span>
              )}

              {item.manual && (
                <button
                  type="button"
                  onClick={() => onOpenManual(item.manual!)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <BookOpen className="h-4 w-4 text-emerald-700" />
                  Como pagar
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onTogglePaid(item)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-60 ${
                    isPaid
                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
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

              {canEdit && onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  aria-label={`Editar ${item.title}`}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              )}

              {canEdit && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(item)}
                  aria-label={`Excluir ${item.title}`}
                  className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 transition hover:bg-rose-50 hover:text-rose-800"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
