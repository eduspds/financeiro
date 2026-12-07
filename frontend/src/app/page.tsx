'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  CreditCard,
  FolderPlus,
  Landmark,
  Ticket,
  Wallet,
} from 'lucide-react';
import { DueAlertsBanner } from '@/components/DueAlertsBanner';
import { ManualModal, type ManualModalData } from '@/components/ManualModal';
import { MonthSelector } from '@/components/MonthSelector';
import { Navbar } from '@/components/Navbar';
import { ScheduleList } from '@/components/ScheduleList';
import { SpaceModal, type SpaceModalTab } from '@/components/SpaceModal';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import {
  accountsApi,
  balancesApi,
  creditCardsApi,
  schedulesApi,
} from '@/lib/api';
import {
  formatCurrency,
  getAccountTypeLabel,
  getInvoiceStatusLabel,
  getMonthDateRangeUtc,
  getSpaceTypeLabel,
} from '@/lib/format';
import type {
  AccountBalanceItem,
  CreditCardSummary,
  MonthlyScheduleItem,
  SpaceBalanceSummary,
} from '@/types/finance';

export default function DashboardPage() {
  const router = useRouter();
  const {
    user,
    isHydrated,
    isLoadingAuth,
    spaces,
    activeSpace,
    activeSpaceId,
    canEdit,
    simpleView,
    selectedYear,
    selectedMonth,
  } = useAuthSpace();

  const [spaceSummary, setSpaceSummary] = useState<SpaceBalanceSummary | null>(
    null,
  );
  const [accountBalances, setAccountBalances] = useState<AccountBalanceItem[]>(
    [],
  );
  const [creditCards, setCreditCards] = useState<CreditCardSummary[]>([]);
  const [schedules, setSchedules] = useState<MonthlyScheduleItem[]>([]);
  const [loadedFetchKey, setLoadedFetchKey] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [dataError, setDataError] = useState<string | null>(null);
  const [updatingScheduleId, setUpdatingScheduleId] = useState<string | null>(
    null,
  );
  const [activeManual, setActiveManual] = useState<ManualModalData | null>(
    null,
  );
  const [onboardingModalTab, setOnboardingModalTab] =
    useState<SpaceModalTab | null>(null);

  const userId = user?.id ?? null;
  const targetFetchKey =
    isHydrated && !isLoadingAuth && userId && activeSpaceId
      ? `${userId}:${activeSpaceId}:${selectedYear}:${selectedMonth}:${simpleView ? '1' : '0'}:r${reloadToken}`
      : null;

  const isLoadingData =
    Boolean(targetFetchKey) && loadedFetchKey !== targetFetchKey;

  useEffect(() => {
    if (!isLoadingAuth && !user) {
      router.replace('/login');
    }
  }, [isLoadingAuth, router, user]);

  useEffect(() => {
    if (!targetFetchKey || !activeSpaceId) {
      return;
    }

    let cancelled = false;
    const spaceId = activeSpaceId;
    const fetchKey = targetFetchKey;

    async function fetchDashboard() {
      const { startDate, endDate } = getMonthDateRangeUtc(
        selectedYear,
        selectedMonth,
      );

      if (simpleView) {
        const [summaryData, schedulesData] = await Promise.all([
          balancesApi.getSpaceSummary(spaceId, startDate, endDate),
          schedulesApi.listMonthly(spaceId, selectedYear, selectedMonth),
        ]);
        return {
          summaryData,
          schedulesData,
          balancesData: [] as AccountBalanceItem[],
          cardSummaries: [] as CreditCardSummary[],
        };
      }

      const [summaryData, schedulesData, balancesData, accountsData] =
        await Promise.all([
          balancesApi.getSpaceSummary(spaceId, startDate, endDate),
          schedulesApi.listMonthly(spaceId, selectedYear, selectedMonth),
          balancesApi.getAccounts(spaceId),
          accountsApi.list(spaceId),
        ]);

      const cardAccounts = accountsData.filter(
        (account) =>
          account.type === 'CREDIT_CARD' && account.creditCard !== null,
      );

      const cardSummaries = await Promise.all(
        cardAccounts.map((account) => creditCardsApi.getSummary(account.id)),
      );

      return { summaryData, schedulesData, balancesData, cardSummaries };
    }

    fetchDashboard()
      .then((result) => {
        if (cancelled) {
          return;
        }
        setDataError(null);
        setSpaceSummary(result.summaryData);
        setSchedules(result.schedulesData);
        setAccountBalances(result.balancesData);
        setCreditCards(result.cardSummaries);
        setLoadedFetchKey(fetchKey);
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        setDataError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar os dados deste espaço.',
        );
        setLoadedFetchKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeSpaceId,
    selectedMonth,
    selectedYear,
    simpleView,
    targetFetchKey,
  ]);

  async function handleToggleSchedulePaid(item: MonthlyScheduleItem) {
    if (!canEdit) {
      return;
    }

    setUpdatingScheduleId(item.id);
    setDataError(null);
    try {
      const nextStatus = item.status === 'PAID' ? 'PENDING' : 'PAID';
      await schedulesApi.upsertOccurrence(item.id, {
        referenceYear: selectedYear,
        referenceMonth: selectedMonth,
        status: nextStatus,
      });
      setReloadToken((prev) => prev + 1);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o status da conta.',
      );
    } finally {
      setUpdatingScheduleId(null);
    }
  }

  if (isLoadingAuth || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Carregando sua conta...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {spaces.length === 0 ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Wallet className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              Vamos começar, {user.name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Você ainda não participa de nenhum espaço financeiro. Crie um
              espaço pessoal ou compartilhado (como &ldquo;Casa&rdquo;) ou entre
              usando um código de convite.
            </p>

            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setOnboardingModalTab('create')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <FolderPlus className="h-4 w-4" />
                Criar primeiro espaço
              </button>

              <button
                type="button"
                onClick={() => setOnboardingModalTab('join')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                <Ticket className="h-4 w-4" />
                Tenho um código de convite
              </button>
            </div>
          </section>
        ) : activeSpace ? (
          <>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {activeSpace.name}
                  </h1>
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {getSpaceTypeLabel(activeSpace.type)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {simpleView
                    ? 'Visão Simples ativa: foco no resumo mensal, alertas e contas do mês.'
                    : 'Resumo financeiro completo do espaço no mês selecionado.'}
                </p>
              </div>

              <MonthSelector />
            </div>

            {dataError && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {dataError}
              </div>
            )}

            <DueAlertsBanner
              schedules={schedules}
              onOpenManual={(manual) => setActiveManual(manual)}
            />

            <section aria-label="Resumo do mês" className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600">
                    Entrou no mês
                  </span>
                  <ArrowUpCircle className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-700 sm:text-3xl">
                  {isLoadingData && !spaceSummary
                    ? '...'
                    : formatCurrency(spaceSummary?.totalIncome ?? '0.00')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Total de receitas registradas no período
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600">
                    Saiu no mês
                  </span>
                  <ArrowDownCircle className="h-5 w-5 text-rose-600" />
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-rose-700 sm:text-3xl">
                  {isLoadingData && !spaceSummary
                    ? '...'
                    : formatCurrency(spaceSummary?.totalExpense ?? '0.00')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Total de despesas registradas no período
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600">
                    Saldo nas contas
                  </span>
                  <Landmark className="h-5 w-5 text-slate-700" />
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {isLoadingData && !spaceSummary
                    ? '...'
                    : formatCurrency(spaceSummary?.accountsTotalBalance ?? '0.00')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Soma atual das contas deste espaço
                </p>
              </div>
            </section>

            {!simpleView && (
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">
                      Contas e Saldos
                    </h2>
                    <span className="text-xs font-medium text-slate-500">
                      {accountBalances.length}{' '}
                      {accountBalances.length === 1 ? 'conta' : 'contas'}
                    </span>
                  </div>

                  {accountBalances.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                      Nenhuma conta cadastrada neste espaço ainda.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      {accountBalances.map((account) => (
                        <div
                          key={account.accountId}
                          className="flex items-center justify-between gap-4 px-5 py-3.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {account.name}
                              </span>
                              {!account.isActive && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                  Inativa
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {getAccountTypeLabel(account.type)}
                            </p>
                          </div>

                          <span
                            className={`text-base font-bold ${
                              Number(account.currentBalance) < 0
                                ? 'text-rose-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {formatCurrency(account.currentBalance)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">
                      Cartões de Crédito
                    </h2>
                    <span className="text-xs font-medium text-slate-500">
                      {creditCards.length}{' '}
                      {creditCards.length === 1 ? 'cartão' : 'cartões'}
                    </span>
                  </div>

                  {creditCards.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                      Nenhum cartão de crédito configurado neste espaço.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {creditCards.map((card) => {
                        const monthInvoice =
                          card.invoices.find(
                            (inv) =>
                              inv.referenceYear === selectedYear &&
                              inv.referenceMonth === selectedMonth,
                          ) ??
                          card.invoices.find((inv) => inv.status === 'OPEN') ??
                          card.invoices[0];

                        return (
                          <div
                            key={card.id}
                            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                                  <CreditCard className="h-5 w-5" />
                                </div>
                                <div>
                                  <h3 className="font-bold text-slate-900">
                                    {card.accountName}
                                  </h3>
                                  <p className="text-xs text-slate-500">
                                    Fecha dia {card.closingDay} • Vence dia{' '}
                                    {card.dueDay}
                                    {card.institution
                                      ? ` • ${card.institution}`
                                      : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right">
                                <p className="text-xs text-slate-500">
                                  Limite disponível
                                </p>
                                <p className="text-base font-bold text-emerald-700">
                                  {formatCurrency(card.availableLimit)}
                                </p>
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3">
                              <div>
                                <span className="block text-slate-500">
                                  Limite total
                                </span>
                                <strong className="text-sm text-slate-900">
                                  {formatCurrency(card.creditLimit)}
                                </strong>
                              </div>
                              <div>
                                <span className="block text-slate-500">
                                  Em aberto
                                </span>
                                <strong className="text-sm text-slate-900">
                                  {formatCurrency(card.usedLimit)}
                                </strong>
                              </div>
                              {monthInvoice && (
                                <div className="col-span-2 sm:col-span-1">
                                  <span className="block text-slate-500">
                                    Fatura {String(monthInvoice.referenceMonth).padStart(2, '0')}/
                                    {monthInvoice.referenceYear} (
                                    {getInvoiceStatusLabel(monthInvoice.status)})
                                  </span>
                                  <strong className="text-sm text-slate-900">
                                    {formatCurrency(monthInvoice.totalAmount)}
                                  </strong>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Contas e Vencimentos do Mês
                  </h2>
                  <p className="text-sm text-slate-600">
                    Acompanhe o que precisa ser pago e abra o passo a passo de
                    cada conta.
                  </p>
                </div>

                <Link
                  href="/agenda"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-emerald-700 shadow-xs transition hover:bg-emerald-50"
                >
                  Abrir calendário e manuais
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {isLoadingData && loadedFetchKey === null ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Carregando contas do mês...
                </div>
              ) : (
                <ScheduleList
                  schedules={schedules}
                  canEdit={canEdit}
                  updatingId={updatingScheduleId}
                  onTogglePaid={handleToggleSchedulePaid}
                  onOpenManual={(manual) => setActiveManual(manual)}
                />
              )}
            </section>
          </>
        ) : null}
      </main>

      <ManualModal
        manual={activeManual}
        onClose={() => setActiveManual(null)}
      />

      {onboardingModalTab && (
        <SpaceModal
          isOpen={true}
          initialTab={onboardingModalTab}
          onClose={() => setOnboardingModalTab(null)}
        />
      )}
    </div>
  );
}
