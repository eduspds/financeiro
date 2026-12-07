import type {
  AccountType,
  InvoiceStatus,
  ScheduleOccurrenceStatus,
  SpaceRole,
  SpaceType,
} from '@/types/finance';

export type DueAlertKind = 'OVERDUE' | 'TODAY' | 'UPCOMING' | null;

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCurrency(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return '—';
  }
  return currencyFormatter.format(numeric);
}

export function formatShortDateBr(
  isoDateOnly: string,
  includeYear = false,
): string {
  const parts = isoDateOnly.split('-');
  if (parts.length !== 3) {
    return isoDateOnly;
  }
  const [year, month, day] = parts;
  return includeYear ? `${day}/${month}/${year}` : `${day}/${month}`;
}

export function formatMonthYearLabel(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getMonthDateRangeUtc(
  year: number,
  month: number,
): { startDate: string; endDate: string } {
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0)).toISOString();
  const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)).toISOString();
  return { startDate, endDate };
}

function getLocalTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToIsoDate(isoDateOnly: string, days: number): string {
  const [y, m, d] = isoDateOnly.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDueAlertKind(
  effectiveDueDate: string,
  status: ScheduleOccurrenceStatus,
): DueAlertKind {
  if (status !== 'PENDING') {
    return null;
  }

  const today = getLocalTodayIsoDate();
  if (effectiveDueDate < today) {
    return 'OVERDUE';
  }
  if (effectiveDueDate === today) {
    return 'TODAY';
  }
  const limitUpcoming = addDaysToIsoDate(today, 3);
  if (effectiveDueDate <= limitUpcoming) {
    return 'UPCOMING';
  }
  return null;
}

export function getAccountTypeLabel(type: AccountType): string {
  switch (type) {
    case 'CHECKING':
      return 'Conta Corrente';
    case 'CASH':
      return 'Dinheiro';
    case 'SAVINGS':
      return 'Poupança';
    case 'VAULT':
      return 'Reserva / Cofre';
    case 'CREDIT_CARD':
      return 'Cartão de Crédito';
  }
}

export function getSpaceRoleLabel(role: SpaceRole): string {
  switch (role) {
    case 'OWNER':
      return 'Proprietário';
    case 'MEMBER':
      return 'Membro';
    case 'VIEWER':
      return 'Leitor';
  }
}

export function getSpaceTypeLabel(type: SpaceType): string {
  return type === 'SHARED' ? 'Compartilhado' : 'Pessoal';
}

export function getInvoiceStatusLabel(status: InvoiceStatus): string {
  switch (status) {
    case 'OPEN':
      return 'Aberta';
    case 'CLOSED':
      return 'Fechada';
    case 'PAID':
      return 'Paga';
  }
}
