export interface ResolvedMonthlyDueDate {
  nominalDueDate: string;
  effectiveDueDate: string;
  wasAdjusted: boolean;
}

export function resolveMonthlyDueDate(
  year: number,
  month: number,
  dueDay: number,
  adjustToNextBusinessDay: boolean,
): ResolvedMonthlyDueDate {
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(dueDay, 1), lastDayOfMonth);
  const nominalDate = new Date(Date.UTC(year, month - 1, clampedDay));
  const nominalDueDate = formatUtcDate(nominalDate);

  if (!adjustToNextBusinessDay) {
    return {
      nominalDueDate,
      effectiveDueDate: nominalDueDate,
      wasAdjusted: false,
    };
  }

  const dayOfWeek = nominalDate.getUTCDay();
  let extraDays = 0;

  if (dayOfWeek === 6) {
    // Saturday -> Monday
    extraDays = 2;
  } else if (dayOfWeek === 0) {
    // Sunday -> Monday
    extraDays = 1;
  }

  if (extraDays === 0) {
    return {
      nominalDueDate,
      effectiveDueDate: nominalDueDate,
      wasAdjusted: false,
    };
  }

  const effectiveDate = new Date(
    Date.UTC(year, month - 1, clampedDay + extraDays),
  );

  return {
    nominalDueDate,
    effectiveDueDate: formatUtcDate(effectiveDate),
    wasAdjusted: true,
  };
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
