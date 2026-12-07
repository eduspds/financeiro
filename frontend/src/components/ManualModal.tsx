'use client';

import { BookOpen, ExternalLink, X } from 'lucide-react';

export interface ManualModalData {
  title: string;
  accessUrl: string | null;
  instructions: string;
}

interface ManualModalProps {
  manual: ManualModalData | null;
  onClose: () => void;
}

export function ManualModal({ manual, onClose }: ManualModalProps) {
  if (!manual) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Passo a passo de pagamento
              </p>
              <h2
                id="manual-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                {manual.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {manual.accessUrl && (
            <a
              href={manual.accessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <ExternalLink className="h-4 w-4" />
              Acessar site ou portal para pagar
            </a>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Instruções
            </h3>
            <p className="whitespace-pre-line text-base leading-relaxed text-slate-800">
              {manual.instructions}
            </p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Entendi, fechar
          </button>
        </div>
      </div>
    </div>
  );
}
