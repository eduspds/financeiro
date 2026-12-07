'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, CreditCard, LayoutDashboard } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';

export default function ContasPage() {
  const router = useRouter();
  const { user, isLoadingAuth, activeSpace } = useAuthSpace();

  useEffect(() => {
    if (!isLoadingAuth && !user) {
      router.replace('/login');
    }
  }, [isLoadingAuth, router, user]);

  if (isLoadingAuth || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Carregando...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CreditCard className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Contas & Cartões de Crédito
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            O gerenciamento dedicado de contas, faturas e compras parceladas{' '}
            {activeSpace ? `do espaço ${activeSpace.name}` : ''} entra na
            próxima etapa. Por enquanto, você já pode acompanhar os saldos e
            limites na Visão Geral.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              <LayoutDashboard className="h-4 w-4" />
              Ver saldos na Visão Geral
            </Link>
            <Link
              href="/agenda"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              <CalendarDays className="h-4 w-4" />
              Abrir Calendário
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
