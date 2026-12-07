'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  ExternalLink,
  FolderPlus,
  Pencil,
  Plus,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { ManualModal, type ManualModalData } from '@/components/ManualModal';
import { Navbar } from '@/components/Navbar';
import { SpaceModal, type SpaceModalTab } from '@/components/SpaceModal';
import { CalendarViewSwitcher } from '@/components/calendar/CalendarViewSwitcher';
import { DayView } from '@/components/calendar/DayView';
import { MonthGrid } from '@/components/calendar/MonthGrid';
import { ScheduleDetailDrawer } from '@/components/calendar/ScheduleDetailDrawer';
import { WeekView } from '@/components/calendar/WeekView';
import { useAuthSpace } from '@/contexts/AuthSpaceContext';
import {
  accountsApi,
  categoriesApi,
  manualsApi,
  schedulesApi,
} from '@/lib/api';
import {
  buildWeekDays,
  formatCalendarHeading,
  getDistinctYearMonths,
  type CalendarViewMode,
} from '@/lib/calendar';
import type {
  AccountItem,
  CategoryItem,
  MonthlyScheduleItem,
  PaymentManual,
} from '@/types/finance';

function normalizeAmountInput(raw: string): string | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) {
    return undefined;
  }
  return trimmed;
}

function getScheduleKey(item: MonthlyScheduleItem): string {
  return `${item.id}:${item.referenceYear}:${item.referenceMonth}`;
}

export default function AgendaPage() {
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
    selectedDate,
    selectedYear,
    selectedMonth,
    selectDate,
    goToToday,
    shiftCalendarPeriod,
  } = useAuthSpace();

  const [viewOverride, setViewOverride] = useState<{
    simpleView: boolean;
    mode: CalendarViewMode;
  } | null>(null);

  const viewMode: CalendarViewMode =
    viewOverride && viewOverride.simpleView === simpleView
      ? viewOverride.mode
      : simpleView
        ? 'WEEK'
        : 'MONTH';

  const [schedules, setSchedules] = useState<MonthlyScheduleItem[]>([]);
  const [manuals, setManuals] = useState<PaymentManual[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CategoryItem[]>(
    [],
  );
  const [loadedFetchKey, setLoadedFetchKey] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [updatingScheduleId, setUpdatingScheduleId] = useState<string | null>(
    null,
  );
  const [selectedScheduleKey, setSelectedScheduleKey] = useState<string | null>(
    null,
  );
  const [activeManual, setActiveManual] = useState<ManualModalData | null>(
    null,
  );
  const [onboardingModalTab, setOnboardingModalTab] =
    useState<SpaceModalTab | null>(null);

  // Estado do modal de Agendamento
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null,
  );
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleDueDay, setScheduleDueDay] = useState('10');
  const [scheduleEstimatedAmount, setScheduleEstimatedAmount] = useState('');
  const [scheduleAdjustBusinessDay, setScheduleAdjustBusinessDay] =
    useState(true);
  const [scheduleAccountId, setScheduleAccountId] = useState('');
  const [scheduleCategoryId, setScheduleCategoryId] = useState('');
  const [scheduleManualId, setScheduleManualId] = useState('');
  const [scheduleNotes, setScheduleNotes] = useState('');
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(
    null,
  );

  // Estado do modal de Manual de Pagamento
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingManualId, setEditingManualId] = useState<string | null>(null);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAccountId, setManualAccountId] = useState('');
  const [manualAccessUrl, setManualAccessUrl] = useState('');
  const [manualInstructions, setManualInstructions] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualFormError, setManualFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoadingAuth && !user) {
      router.replace('/login');
    }
  }, [isLoadingAuth, router, user]);

  const weekDays = buildWeekDays(selectedDate, selectedMonth);
  const requiredMonths =
    viewMode === 'WEEK'
      ? getDistinctYearMonths(weekDays)
      : [{ year: selectedYear, month: selectedMonth }];

  const monthsKey = requiredMonths
    .map((pair) => `${pair.year}-${pair.month}`)
    .join(',');

  const userId = user?.id ?? null;
  const targetFetchKey =
    isHydrated && !isLoadingAuth && userId && activeSpaceId
      ? `${userId}:${activeSpaceId}:${monthsKey}:${canEdit ? '1' : '0'}:r${reloadToken}`
      : null;

  const isLoading = Boolean(targetFetchKey) && loadedFetchKey !== targetFetchKey;

  useEffect(() => {
    if (!targetFetchKey || !activeSpaceId) {
      return;
    }

    let cancelled = false;
    const spaceId = activeSpaceId;
    const fetchKey = targetFetchKey;
    const monthPairs = monthsKey.split(',').map((entry) => {
      const [y, m] = entry.split('-').map(Number);
      return { year: y, month: m };
    });

    async function fetchAgenda() {
      const [monthlyLists, manualsData, accountsData, categoriesData] =
        await Promise.all([
          Promise.all(
            monthPairs.map((pair) =>
              schedulesApi.listMonthly(spaceId, pair.year, pair.month),
            ),
          ),
          manualsApi.list(spaceId),
          canEdit ? accountsApi.list(spaceId) : Promise.resolve([]),
          canEdit
            ? categoriesApi.list(spaceId, 'EXPENSE')
            : Promise.resolve([]),
        ]);

      return {
        schedulesData: monthlyLists.flat(),
        manualsData,
        accountsData,
        categoriesData,
      };
    }

    fetchAgenda()
      .then((result) => {
        if (cancelled) {
          return;
        }
        setError(null);
        setSchedules(result.schedulesData);
        setManuals(result.manualsData);
        setAccounts(result.accountsData);
        setExpenseCategories(result.categoriesData);
        setLoadedFetchKey(fetchKey);
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar agenda e manuais.',
        );
        setLoadedFetchKey(fetchKey);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSpaceId, canEdit, monthsKey, targetFetchKey]);

  const selectedSchedule =
    selectedScheduleKey === null
      ? null
      : (schedules.find(
          (item) => getScheduleKey(item) === selectedScheduleKey,
        ) ?? null);

  function triggerReload() {
    setReloadToken((prev) => prev + 1);
  }

  async function handleTogglePaid(item: MonthlyScheduleItem) {
    if (!canEdit) {
      return;
    }
    setUpdatingScheduleId(item.id);
    setError(null);
    try {
      const nextStatus = item.status === 'PAID' ? 'PENDING' : 'PAID';
      await schedulesApi.upsertOccurrence(item.id, {
        referenceYear: item.referenceYear,
        referenceMonth: item.referenceMonth,
        status: nextStatus,
      });
      triggerReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a conta.',
      );
    } finally {
      setUpdatingScheduleId(null);
    }
  }

  function openNewScheduleModal(initialDueDay = 10, isoDate?: string) {
    if (isoDate) {
      selectDate(isoDate);
    }
    setEditingScheduleId(null);
    setScheduleTitle('');
    setScheduleDueDay(String(initialDueDay));
    setScheduleEstimatedAmount('');
    setScheduleAdjustBusinessDay(true);
    setScheduleAccountId('');
    setScheduleCategoryId('');
    setScheduleManualId('');
    setScheduleNotes('');
    setScheduleFormError(null);
    setScheduleModalOpen(true);
  }

  function openEditScheduleModal(item: MonthlyScheduleItem) {
    setSelectedScheduleKey(null);
    setEditingScheduleId(item.id);
    setScheduleTitle(item.title);
    setScheduleDueDay(String(item.dueDay));
    setScheduleEstimatedAmount(item.estimatedAmount ?? '');
    setScheduleAdjustBusinessDay(item.adjustToNextBusinessDay);
    setScheduleAccountId(item.account?.id ?? '');
    setScheduleCategoryId(item.category?.id ?? '');
    setScheduleManualId(item.manual?.id ?? '');
    setScheduleNotes(item.notes ?? '');
    setScheduleFormError(null);
    setScheduleModalOpen(true);
  }

  async function handleScheduleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeSpace) {
      return;
    }

    const parsedDueDay = Number(scheduleDueDay);
    if (!scheduleTitle.trim()) {
      setScheduleFormError('Informe o nome da conta.');
      return;
    }
    if (
      !Number.isInteger(parsedDueDay) ||
      parsedDueDay < 1 ||
      parsedDueDay > 31
    ) {
      setScheduleFormError('O dia do vencimento deve ser entre 1 e 31.');
      return;
    }

    const normalizedAmount = normalizeAmountInput(scheduleEstimatedAmount);

    setScheduleSubmitting(true);
    setScheduleFormError(null);

    try {
      if (editingScheduleId) {
        await schedulesApi.update(editingScheduleId, {
          title: scheduleTitle.trim(),
          dueDay: parsedDueDay,
          estimatedAmount: normalizedAmount ?? null,
          adjustToNextBusinessDay: scheduleAdjustBusinessDay,
          accountId: scheduleAccountId || null,
          categoryId: scheduleCategoryId || null,
          manualId: scheduleManualId || null,
          notes: scheduleNotes.trim() || null,
        });
      } else {
        await schedulesApi.create({
          spaceId: activeSpace.id,
          title: scheduleTitle.trim(),
          dueDay: parsedDueDay,
          adjustToNextBusinessDay: scheduleAdjustBusinessDay,
          ...(normalizedAmount ? { estimatedAmount: normalizedAmount } : {}),
          ...(scheduleAccountId ? { accountId: scheduleAccountId } : {}),
          ...(scheduleCategoryId ? { categoryId: scheduleCategoryId } : {}),
          ...(scheduleManualId ? { manualId: scheduleManualId } : {}),
          ...(scheduleNotes.trim() ? { notes: scheduleNotes.trim() } : {}),
        });
      }

      setScheduleModalOpen(false);
      triggerReload();
    } catch (err) {
      setScheduleFormError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar conta na agenda.',
      );
    } finally {
      setScheduleSubmitting(false);
    }
  }

  async function handleDeleteSchedule(item: MonthlyScheduleItem) {
    if (!canEdit) {
      return;
    }
    const confirmed = window.confirm(
      `Deseja remover "${item.title}" da agenda recorrente?`,
    );
    if (!confirmed) {
      return;
    }
    setError(null);
    try {
      await schedulesApi.remove(item.id);
      setSelectedScheduleKey(null);
      triggerReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível excluir o agendamento.',
      );
    }
  }

  function openNewManualModal() {
    setEditingManualId(null);
    setManualTitle('');
    setManualAccountId('');
    setManualAccessUrl('');
    setManualInstructions('');
    setManualFormError(null);
    setManualModalOpen(true);
  }

  function openEditManualModal(manual: PaymentManual) {
    setEditingManualId(manual.id);
    setManualTitle(manual.title);
    setManualAccountId(manual.accountId ?? '');
    setManualAccessUrl(manual.accessUrl ?? '');
    setManualInstructions(manual.instructions);
    setManualFormError(null);
    setManualModalOpen(true);
  }

  async function handleManualSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeSpace) {
      return;
    }

    if (!manualTitle.trim() || !manualInstructions.trim()) {
      setManualFormError('Informe título e instruções do manual.');
      return;
    }

    setManualSubmitting(true);
    setManualFormError(null);
    try {
      if (editingManualId) {
        await manualsApi.update(editingManualId, {
          title: manualTitle.trim(),
          accountId: manualAccountId || null,
          accessUrl: manualAccessUrl.trim() || null,
          instructions: manualInstructions.trim(),
        });
      } else {
        await manualsApi.create({
          spaceId: activeSpace.id,
          title: manualTitle.trim(),
          instructions: manualInstructions.trim(),
          ...(manualAccountId ? { accountId: manualAccountId } : {}),
          ...(manualAccessUrl.trim()
            ? { accessUrl: manualAccessUrl.trim() }
            : {}),
        });
      }

      setManualModalOpen(false);
      triggerReload();
    } catch (err) {
      setManualFormError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar manual de pagamento.',
      );
    } finally {
      setManualSubmitting(false);
    }
  }

  async function handleDeleteManual(manual: PaymentManual) {
    if (!canEdit) {
      return;
    }
    const confirmed = window.confirm(
      `Deseja excluir o manual "${manual.title}"?`,
    );
    if (!confirmed) {
      return;
    }
    setError(null);
    try {
      await manualsApi.remove(manual.id);
      triggerReload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível excluir o manual.',
      );
    }
  }

  if (isLoadingAuth || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Carregando...
      </div>
    );
  }

  const calendarHeading = formatCalendarHeading(
    selectedDate,
    selectedYear,
    selectedMonth,
    viewMode,
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {spaces.length === 0 ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CalendarDays className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              Crie ou entre em um espaço primeiro
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Para usar o calendário de contas e os manuais de pagamento, crie um
              espaço ou informe um código de convite.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setOnboardingModalTab('create')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <FolderPlus className="h-4 w-4" />
                Criar espaço
              </button>
              <button
                type="button"
                onClick={() => setOnboardingModalTab('join')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                <Ticket className="h-4 w-4" />
                Usar convite
              </button>
            </div>
          </section>
        ) : activeSpace ? (
          <>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Calendário de Vencimentos
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Espaço: <strong className="text-slate-800">{activeSpace.name}</strong>
                  {' • '}Clique em qualquer conta para marcar como paga e ver o
                  passo a passo.
                </p>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openNewScheduleModal(10)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    Nova conta na agenda
                  </button>
                  <button
                    type="button"
                    onClick={openNewManualModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
                  >
                    <BookOpen className="h-4 w-4 text-emerald-700" />
                    Novo manual
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <CalendarViewSwitcher
              viewMode={viewMode}
              onChangeViewMode={(nextMode) =>
                setViewOverride({ simpleView, mode: nextMode })
              }
              heading={calendarHeading}
              onPrev={() => shiftCalendarPeriod(viewMode, -1)}
              onNext={() => shiftCalendarPeriod(viewMode, 1)}
              onToday={goToToday}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Pago
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Atrasada
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Hoje ou próx. 3 dias
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                  Prevista
                </span>
              </div>

              {isLoading && (
                <span className="font-medium text-emerald-700">
                  Atualizando calendário...
                </span>
              )}
            </div>

            {isLoading && loadedFetchKey === null ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                Carregando vencimentos...
              </div>
            ) : viewMode === 'MONTH' ? (
              <MonthGrid
                year={selectedYear}
                month={selectedMonth}
                selectedDate={selectedDate}
                schedules={schedules}
                canEdit={canEdit}
                onSelectSchedule={(item) =>
                  setSelectedScheduleKey(getScheduleKey(item))
                }
                onSelectDay={selectDate}
                onCreateAtDay={
                  canEdit
                    ? (dueDay, isoDate) => openNewScheduleModal(dueDay, isoDate)
                    : undefined
                }
              />
            ) : viewMode === 'WEEK' ? (
              <WeekView
                days={weekDays}
                selectedDate={selectedDate}
                schedules={schedules}
                canEdit={canEdit}
                onSelectSchedule={(item) =>
                  setSelectedScheduleKey(getScheduleKey(item))
                }
                onSelectDay={selectDate}
                onCreateAtDay={
                  canEdit
                    ? (dueDay, isoDate) => openNewScheduleModal(dueDay, isoDate)
                    : undefined
                }
              />
            ) : (
              <DayView
                isoDate={selectedDate}
                schedules={schedules}
                canEdit={canEdit}
                updatingId={updatingScheduleId}
                onSelectSchedule={(item) =>
                  setSelectedScheduleKey(getScheduleKey(item))
                }
                onTogglePaid={handleTogglePaid}
                onCreateAtDay={
                  canEdit
                    ? (dueDay, isoDate) => openNewScheduleModal(dueDay, isoDate)
                    : undefined
                }
              />
            )}

            <section className="space-y-4 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <BookOpen className="h-5 w-5 text-emerald-700" />
                    Manuais de Pagamento
                  </h2>
                  <p className="text-sm text-slate-600">
                    Guias passo a passo com links diretos cadastrados neste
                    espaço.
                  </p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={openNewManualModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Plus className="h-4 w-4 text-emerald-700" />
                    Adicionar manual
                  </button>
                )}
              </div>

              {manuals.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  Nenhum manual de pagamento cadastrado neste espaço ainda.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {manuals.map((manual) => (
                    <div
                      key={manual.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900">
                            {manual.title}
                          </h3>
                          {canEdit && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditManualModal(manual)}
                                aria-label={`Editar ${manual.title}`}
                                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteManual(manual)}
                                aria-label={`Excluir ${manual.title}`}
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="line-clamp-2 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                          {manual.instructions}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveManual({
                              title: manual.title,
                              accessUrl: manual.accessUrl,
                              instructions: manual.instructions,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Ler passo a passo
                        </button>

                        {manual.accessUrl && (
                          <a
                            href={manual.accessUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Abrir site
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>

      <ScheduleDetailDrawer
        schedule={selectedSchedule}
        canEdit={canEdit}
        isUpdating={
          selectedSchedule !== null &&
          updatingScheduleId === selectedSchedule.id
        }
        onClose={() => setSelectedScheduleKey(null)}
        onTogglePaid={handleTogglePaid}
        onEdit={openEditScheduleModal}
        onDelete={handleDeleteSchedule}
      />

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

      {scheduleModalOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingScheduleId
                  ? 'Editar conta da agenda'
                  : 'Nova conta na agenda'}
              </h2>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4 p-6">
              {scheduleFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {scheduleFormError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Nome da conta *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  placeholder="Ex.: Conta de Luz (Enel)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Dia do vencimento *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={scheduleDueDay}
                    onChange={(e) => setScheduleDueDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Valor estimado (R$)
                  </label>
                  <input
                    type="text"
                    value={scheduleEstimatedAmount}
                    onChange={(e) => setScheduleEstimatedAmount(e.target.value)}
                    placeholder="Ex.: 185.00"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={scheduleAdjustBusinessDay}
                  onChange={(e) =>
                    setScheduleAdjustBusinessDay(e.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  Ajustar automaticamente para o próximo dia útil (fins de
                  semana e feriados)
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Conta (opcional)
                  </label>
                  <select
                    value={scheduleAccountId}
                    onChange={(e) => setScheduleAccountId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Sem conta vinculada</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Categoria (opcional)
                  </label>
                  <select
                    value={scheduleCategoryId}
                    onChange={(e) => setScheduleCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Sem categoria</option>
                    {expenseCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Manual de pagamento (opcional)
                </label>
                <select
                  value={scheduleManualId}
                  onChange={(e) => setScheduleManualId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Sem manual vinculado</option>
                  {manuals.map((manual) => (
                    <option key={manual.id} value={manual.id}>
                      {manual.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  placeholder="Ex.: Débito automático ou boleto por e-mail"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={scheduleSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {scheduleSubmitting ? 'Salvando...' : 'Salvar conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {manualModalOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingManualId
                  ? 'Editar manual de pagamento'
                  : 'Novo manual de pagamento'}
              </h2>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-4 p-6">
              {manualFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {manualFormError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Título do manual *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Ex.: Como pagar a conta de água (Sabesp)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Conta relacionada (opcional)
                </label>
                <select
                  value={manualAccountId}
                  onChange={(e) => setManualAccountId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Nenhuma conta específica</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Link do portal / site (opcional)
                </label>
                <input
                  type="url"
                  value={manualAccessUrl}
                  onChange={(e) => setManualAccessUrl(e.target.value)}
                  placeholder="https://agenciavirtual.sabesp.com.br"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Passo a passo detalhado *
                </label>
                <textarea
                  required
                  rows={5}
                  value={manualInstructions}
                  onChange={(e) => setManualInstructions(e.target.value)}
                  placeholder={
                    '1. Acesse o portal\n2. Informe o CPF do titular\n3. Copie o código Pix ou boleto e pague no aplicativo do banco'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={manualSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {manualSubmitting ? 'Salvando...' : 'Salvar manual'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
