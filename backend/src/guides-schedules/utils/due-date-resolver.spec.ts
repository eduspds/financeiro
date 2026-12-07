import { resolveMonthlyDueDate } from './due-date-resolver';

describe('resolveMonthlyDueDate', () => {
  it('should keep weekday due dates unchanged', () => {
    // 2026-12-07 is Monday
    expect(resolveMonthlyDueDate(2026, 12, 7, true)).toEqual({
      nominalDueDate: '2026-12-07',
      effectiveDueDate: '2026-12-07',
      wasAdjusted: false,
    });
  });

  it('should advance Saturday to the following Monday including month rollover', () => {
    // 2026-10-31 is Saturday -> 2026-11-02 is Monday
    expect(resolveMonthlyDueDate(2026, 10, 31, true)).toEqual({
      nominalDueDate: '2026-10-31',
      effectiveDueDate: '2026-11-02',
      wasAdjusted: true,
    });
  });

  it('should advance Sunday to the following Monday', () => {
    // 2026-12-06 is Sunday -> 2026-12-07 is Monday
    expect(resolveMonthlyDueDate(2026, 12, 6, true)).toEqual({
      nominalDueDate: '2026-12-06',
      effectiveDueDate: '2026-12-07',
      wasAdjusted: true,
    });
  });

  it('should clamp dueDay=31 to the last day of February in regular and leap years', () => {
    // 2026-02-28 is Saturday -> 2026-03-02 Monday when adjusting
    expect(resolveMonthlyDueDate(2026, 2, 31, true)).toEqual({
      nominalDueDate: '2026-02-28',
      effectiveDueDate: '2026-03-02',
      wasAdjusted: true,
    });

    // 2028-02-29 is Tuesday (leap year)
    expect(resolveMonthlyDueDate(2028, 2, 31, true)).toEqual({
      nominalDueDate: '2028-02-29',
      effectiveDueDate: '2028-02-29',
      wasAdjusted: false,
    });
  });

  it('should not adjust weekends when adjustToNextBusinessDay is false', () => {
    // 2026-12-05 is Saturday
    expect(resolveMonthlyDueDate(2026, 12, 5, false)).toEqual({
      nominalDueDate: '2026-12-05',
      effectiveDueDate: '2026-12-05',
      wasAdjusted: false,
    });
  });
});
