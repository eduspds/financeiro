import { getDueAlertKind } from '@/lib/format';
import type { MonthlyScheduleItem } from '@/types/finance';

export type CalendarViewMode = 'MONTH' | 'WEEK' | 'DAY';

export interface CalendarDayCell {
  isoDate: string;
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export type ScheduleVisualTone =
  | 'PAID'
  | 'OVERDUE'
  | 'DUE_SOON'
  | 'UPCOMING'
  | 'SKIPPED';

export const WEEKDAY_SHORT_LABELS = [
  'Dom',
  'Seg',
  'Ter',
  'Qua',
  'Qui',
  'Sex',
  'Sáb',
] as const;

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(isoDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function toIsoDate(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftIsoDate(
  isoDate: string,
  mode: CalendarViewMode,
  delta: -1 | 1,
): string {
  const { year, month, day } = parseIsoDate(isoDate);

  if (mode === 'DAY') {
    return toIsoDate(year, month, day + delta);
  }

  if (mode === 'WEEK') {
    return toIsoDate(year, month, day + delta * 7);
  }

  const rawTargetMonth = month - 1 + delta;
  const targetDate = new Date(Date.UTC(year, rawTargetMonth, 1));
  const targetYear = targetDate.getUTCFullYear();
  const targetMonth = targetDate.getUTCMonth() + 1;
  const maxDay = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return toIsoDate(targetYear, targetMonth, clampedDay);
}

function buildDayCell(
  date: Date,
  activeMonth: number,
  todayIso: string,
): CalendarDayCell {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const dayOfWeek = date.getUTCDay();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    isoDate,
    year,
    month,
    day,
    dayOfWeek,
    isCurrentMonth: month === activeMonth,
    isToday: isoDate === todayIso,
    isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
  };
}

export function buildMonthGridDays(
  year: number,
  month: number,
  todayIso = getLocalTodayIso(),
): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year, month, 0));

  const startOffset = firstOfMonth.getUTCDay();
  const endOffset = 6 - lastOfMonth.getUTCDay();

  const gridStart = new Date(Date.UTC(year, month - 1, 1 - startOffset));
  const gridEnd = new Date(
    Date.UTC(year, month - 1, lastOfMonth.getUTCDate() + endOffset),
  );

  const cells: CalendarDayCell[] = [];
  const cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    cells.push(buildDayCell(cursor, month, todayIso));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return cells;
}

export function buildWeekDays(
  anchorIsoDate: string,
  activeMonth?: number,
  todayIso = getLocalTodayIso(),
): CalendarDayCell[] {
  const { year, month, day } = parseIsoDate(anchorIsoDate);
  const anchor = new Date(Date.UTC(year, month - 1, day));
  const startOfWeek = new Date(
    Date.UTC(year, month - 1, day - anchor.getUTCDay()),
  );
  const referenceMonth = activeMonth ?? month;

  const days: CalendarDayCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const current = new Date(startOfWeek);
    current.setUTCDate(startOfWeek.getUTCDate() + i);
    days.push(buildDayCell(current, referenceMonth, todayIso));
  }

  return days;
}

export function getDistinctYearMonths(
  days: CalendarDayCell[],
): Array<{ year: number; month: number }> {
  const seen = new Set<string>();
  const result: Array<{ year: number; month: number }> = [];

  for (const cell of days) {
    const key = `${cell.year}-${cell.month}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ year: cell.year, month: cell.month });
    }
  }

  return result;
}

function capitalizeFirst(value: string): string {
  return value.length > 0
    ? value.charAt(0).toUpperCase() + value.slice(1)
    : value;
}

export function formatCalendarHeading(
  selectedDate: string,
  selectedYear: number,
  selectedMonth: number,
  mode: CalendarViewMode,
): string {
  if (mode === 'MONTH') {
    const date = new Date(selectedYear, selectedMonth - 1, 1);
    const label = new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
    }).format(date);
    return capitalizeFirst(label);
  }

  if (mode === 'DAY') {
    const { year, month, day } = parseIsoDate(selectedDate);
    const date = new Date(year, month - 1, day);
    const label = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return capitalizeFirst(label);
  }

  const weekDays = buildWeekDays(selectedDate, selectedMonth);
  const first = weekDays[0];
  const last = weekDays[weekDays.length - 1];

  const firstLocal = new Date(first.year, first.month - 1, first.day);
  const lastLocal = new Date(last.year, last.month - 1, last.day);
  const shortMonthFormatter = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  });

  if (first.year === last.year) {
    return `${shortMonthFormatter.format(firstLocal)} – ${shortMonthFormatter.format(lastLocal)} de ${last.year}`;
  }

  return `${shortMonthFormatter.format(firstLocal)} ${first.year} – ${shortMonthFormatter.format(lastLocal)} ${last.year}`;
}

export function getScheduleVisualTone(
  item: MonthlyScheduleItem,
): ScheduleVisualTone {
  if (item.status === 'PAID') {
    return 'PAID';
  }
  if (item.status === 'SKIPPED') {
    return 'SKIPPED';
  }

  const alert = getDueAlertKind(item.effectiveDueDate, item.status);
  if (alert === 'OVERDUE') {
    return 'OVERDUE';
  }
  if (alert === 'TODAY' || alert === 'UPCOMING') {
    return 'DUE_SOON';
  }

  return 'UPCOMING';
}

export function getOriginalDayNumber(nominalDueDate: string): string {
  const parts = nominalDueDate.split('-');
  return parts[2] ?? nominalDueDate;
}
