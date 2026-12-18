import {
  STATEMENT_PRESET_LABEL_KEYS,
  statementPresetRange,
  zonedToday,
  type StatementRange,
} from './statement-period';

/**
 * The periods a dashboard or report reads over — Today, This week, This month,
 * Last 3 months, This year, This financial year and Custom — ONE definition
 * for the studio apps, mWeb and the Partner app. Days are read in the BUSINESS
 * time zone, like the wallet statement's presets (statement-period.ts), which
 * this reuses for the months and the financial year. Every range ends today:
 * a report never reaches into the future. A custom range is validated with
 * `statementRangeError` (no future day, at most 366 days).
 */
export const REPORT_PERIODS = [
  'TODAY',
  'THIS_WEEK',
  'THIS_MONTH',
  'LAST_3_MONTHS',
  'THIS_YEAR',
  'THIS_FINANCIAL_YEAR',
  'CUSTOM',
] as const;

export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** Translation key per period, written out in full so the key check can see each one. */
export const REPORT_PERIOD_LABEL_KEYS: Record<ReportPeriod, string> = {
  TODAY: 'withdraw.statement.presetToday',
  THIS_WEEK: 'withdraw.statement.presetThisWeek',
  THIS_MONTH: STATEMENT_PRESET_LABEL_KEYS.THIS_MONTH,
  LAST_3_MONTHS: STATEMENT_PRESET_LABEL_KEYS.LAST_3_MONTHS,
  THIS_YEAR: 'withdraw.statement.presetThisYear',
  THIS_FINANCIAL_YEAR: STATEMENT_PRESET_LABEL_KEYS.THIS_FINANCIAL_YEAR,
  CUSTOM: STATEMENT_PRESET_LABEL_KEYS.CUSTOM,
};

const DAY_MS = 86_400_000;

const dayBefore = (key: string, days: number): string =>
  new Date(Date.parse(`${key}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);

/** Monday of the week `today` falls in (an Indian business week starts on Monday). */
const weekStart = (today: string): string => {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return dayBefore(today, (weekday + 6) % 7);
};

/** The days a period covers at `now` in `timeZone`; null for CUSTOM, whose days the reader picks. */
export function reportPeriodRange(period: ReportPeriod, now: Date, timeZone: string): StatementRange | null {
  const today = zonedToday(now, timeZone);
  switch (period) {
    case 'TODAY':
      return { from: today, to: today };
    case 'THIS_WEEK':
      return { from: weekStart(today), to: today };
    case 'THIS_YEAR':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'CUSTOM':
      return null;
    default:
      return statementPresetRange(period, now, timeZone);
  }
}

/** What a period picker holds: a period, and the two days used when it is CUSTOM. */
export interface ReportPeriodChoice {
  preset: ReportPeriod;
  from: string;
  to: string;
}

/** The range a choice asks for: the period's own days, or the custom days exactly as picked. */
export function resolveReportRange(choice: Readonly<ReportPeriodChoice>, now: Date, timeZone: string): StatementRange {
  return reportPeriodRange(choice.preset, now, timeZone) ?? { from: choice.from, to: choice.to };
}
