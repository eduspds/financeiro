'use client';

import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Info,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { getScheduleVisualTone, type ScheduleVisualTone } from '@/lib/calendar';
import { formatCurrency, formatShortDateBr } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

interface ScheduleDetailDrawerProps {
  schedule: MonthlyScheduleItem | null;
  canEdit: boolean;
  isUpdating: boolean;
  onClose: () => void;
  onTogglePaid: (item: MonthlyScheduleItem) => void;
  onEdit: (item: MonthlyScheduleItem) => void;
  onDelete: (item: MonthlyScheduleItem) => void;
}

const STATUS_BADGE: Record<
  ScheduleVisualTone,
  { label: string; classes: string }
> = {
  PAID: { label: 'Pago', classes: 'bg-emerald-100 text-emerald-800' },
  OVERDUE: { label: 'Atrasada', classes: 'bg-rose-100 text-rose-800' },
  DUE_SOON: {
    label: 'Vence em breve',
    classes: 'bg-amber-100 text-amber-900',
  },
  UPCOMING: { label: 'Pendente', classes: 'bg-sky-100 text-sky-800' },
  SKIPPED: { label: 'Ignorado', classes: 'bg-slate-200 text-slate-700' },
};

export function ScheduleDetailDrawer({
  schedule,
  canEdit,
  isUpdating,
  onClose,
  onTogglePaid,
  onEdit,
  onDelete,
}: ScheduleDetailDrawerProps) {
  if (!schedule) {
    return null;
  }

  const tone = getScheduleVisualTone(schedule);
  const badge = STATUS_BADGE[tone];
  const isPaid = schedule.status === 'PAID';
  const displayAmount = schedule.paidAmount ?? schedule.estimatedAmount;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-schedule-title"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-5">
          <div className="space-y-1.5">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.classes}`}
            >
              {badge.label}
            </span>
            <h2
              id="drawer-schedule-title"
              className="text-xl font-bold text-slate-900"
            >
              {schedule.title}
            </h2>
            {displayAmount && (
              <p className="text-lg font-bold text-emerald-700">
                {formatCurrency(displayAmount)}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Calendar className="h-4 w-4 text-emerald-700" />
              <span>
                Vencimento em{' '}
                {formatShortDateBr(schedule.effectiveDueDate, true)}
              </span>
            </div>

            {schedule.wasAdjusted && (
              <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <span>
                  Data original no dia{' '}
                  <strong>
                    {formatShortDateBr(schedule.nominalDueDate, true)}
                  </strong>
                  , ajustada automaticamente para o próximo dia útil.
                </span>
              </div>
            )}

            {schedule.account && (
              <p className="text-slate-600">
                <strong className="text-slate-800">Conta:</strong>{' '}
                {schedule.account.name}
              </p>
            )}

            {schedule.category && (
              <p className="text-slate-600">
                <strong className="text-slate-800">Categoria:</strong>{' '}
                {schedule.category.name}
              </p>
            )}

            {schedule.notes && (
              <p className="text-slate-600">
                <strong className="text-slate-800">Observações:</strong>{' '}
                {schedule.notes}
              </p>
            )}
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onTogglePaid(schedule)}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold transition disabled:opacity-60 ${
                isPaid
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
              }`}
            >
              <CheckCircle2 className="h-5 w-5" />
              {isUpdating
                ? 'Salvando...'
                : isPaid
                  ? 'Desfazer Pagamento'
                  : 'Marcar como Pago'}
            </button>
          )}

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-700" />
              <h3 className="text-base font-bold text-slate-900">
                Manual de Pagamento
              </h3>
            </div>

            {schedule.manual ? (
              <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-sm font-bold text-slate-900">
                  {schedule.manual.title}
                </p>

                {schedule.manual.accessUrl && (
                  <a
                    href={schedule.manual.accessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Abrir site ou portal de pagamento
                  </a>
                )}

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Passo a passo
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800 sm:text-base">
                    {schedule.manual.instructions}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                Nenhum manual de pagamento vinculado a esta conta.
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(schedule)}
                    className="ml-2 font-semibold text-emerald-700 underline hover:text-emerald-800"
                  >
                    Vincular manual
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {canEdit && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              onClick={() => onEdit(schedule)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
              Editar agendamento
            </button>

            <button
              type="button"
              onClick={() => onDelete(schedule)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              Excluir
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
