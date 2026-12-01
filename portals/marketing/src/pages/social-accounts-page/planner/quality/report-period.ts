import { addDays, parse } from 'date-fns';

/** The stretch of the calendar a quality report covers. */
export const REPORT_PERIODS = ['BOTH', 'LAST', 'NEXT'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const PERIOD_LABEL: Record<ReportPeriod, string> = {
  BOTH: 'marketing.planner.periodBoth',
  LAST: 'marketing.planner.periodLast',
  NEXT: 'marketing.planner.periodNext',
};

const DAYS = 30;
const OFFSETS: Record<ReportPeriod, { from: number; to: number }> = {
  BOTH: { from: -DAYS, to: DAYS },
  LAST: { from: -DAYS, to: 1 },
  NEXT: { from: 0, to: DAYS },
};

/** The instants a period covers around `today` ('yyyy-MM-dd'): whole days, so the same report is asked for all day. */
export function reportRange(period: ReportPeriod, today: string): { from: string; to: string } {
  const midnight = parse(today, 'yyyy-MM-dd', new Date());
  const { from, to } = OFFSETS[period];
  return { from: addDays(midnight, from).toISOString(), to: addDays(midnight, to).toISOString() };
}
