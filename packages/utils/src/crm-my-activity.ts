/**
 * CRM home › Your recent activity: the framework-free half shared by the CRM
 * portal (MUI) and the Duncit CRM app (Tamagui) — the periods the person can
 * pick, the window of days each one asks the server for (`crmMyActivity`),
 * stepping a day, month or year back and forth, and the figures shown.
 */

/** Today (the default), one day, one month, the last three months, one year, or From–To. */
export type CrmActivityPeriod = 'today' | 'date' | 'month' | 'last3Months' | 'year' | 'custom';

/** The periods in the order the picker offers them. */
export const CRM_ACTIVITY_PERIODS: readonly CrmActivityPeriod[] = ['today', 'date', 'month', 'last3Months', 'year', 'custom'];

export const CRM_ACTIVITY_DEFAULT_PERIOD: CrmActivityPeriod = 'today';

/** The periods stepped back and forth a unit at a time from an anchor day. */
export const CRM_ACTIVITY_STEPPED: readonly CrmActivityPeriod[] = ['date', 'month', 'year'];

export interface CrmActivityPick {
  period: CrmActivityPeriod;
  /** Any day inside the day, month or year shown (date, month and year periods). */
  anchor: Date;
  /** Custom only: the first and last day. */
  from?: Date | null;
  to?: Date | null;
}

/** The window the server counts, both ends yyyy-MM-dd and included. */
export interface CrmActivityWindow {
  from: string;
  to: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A calendar day as yyyy-MM-dd, read on the device's own calendar. */
export const crmActivityDay = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const earlier = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

function bounds(pick: CrmActivityPick, today: Date): [Date, Date] | null {
  const { anchor } = pick;
  switch (pick.period) {
    case 'date':
      return [startOfDay(anchor), earlier(startOfDay(anchor), today)];
    case 'month':
      return [new Date(anchor.getFullYear(), anchor.getMonth(), 1), earlier(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0), today)];
    case 'last3Months':
      return [new Date(today.getFullYear(), today.getMonth() - 3, today.getDate() + 1), today];
    case 'year':
      return [new Date(anchor.getFullYear(), 0, 1), earlier(new Date(anchor.getFullYear(), 11, 31), today)];
    case 'custom':
      return pick.from && pick.to ? [startOfDay(pick.from), startOfDay(pick.to)] : null;
    default:
      return [today, today];
  }
}

/**
 * The days a pick counts, never past today. Null while Custom still misses a
 * day, or when its To is before its From: there is nothing to ask for yet.
 */
export function crmActivityWindow(pick: CrmActivityPick, now: Date = new Date()): CrmActivityWindow | null {
  const range = bounds(pick, startOfDay(now));
  if (!range || range[0].getTime() > range[1].getTime()) return null;
  return { from: crmActivityDay(range[0]), to: crmActivityDay(range[1]) };
}

/** The anchor moved one day, month or year (`step` -1 back, 1 forward), kept on the 1st so a month never overflows. */
export function crmActivityStep(pick: CrmActivityPick, step: 1 | -1): Date {
  const { anchor } = pick;
  if (pick.period === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + step, 1);
  if (pick.period === 'year') return new Date(anchor.getFullYear() + step, 0, 1);
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + step);
}

/** Whether stepping forward stays on or before today: the future has no activity. */
export function crmActivityCanStepForward(pick: CrmActivityPick, now: Date = new Date()): boolean {
  const next = crmActivityWindow({ ...pick, anchor: crmActivityStep(pick, 1) }, now);
  return next !== null;
}

/** A month named by its first day (yyyy-MM-01), in the device's language: "December 2026". */
export function crmActivityMonthLabel(day: string, locale?: string): string {
  const first = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, 1);
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(first);
}

/** The figures shape `crmMyActivity` answers with. */
export interface CrmMyActivityLike {
  calls: number;
  people_called: number;
  status_changes: number;
  manual_logs: number;
  manual_logs_added: number;
  manual_logs_edited: number;
  manual_logs_deleted: number;
}

export type CrmActivityTileKey = 'calls' | 'status_changes' | 'manual_logs';

export interface CrmActivityTile {
  key: CrmActivityTileKey;
  value: number;
  /** The words under the figure, with the numbers they name. */
  hint: { key: string; vars: Record<string, number> };
}

/** The three tiles, in order: calls placed (to how many people), stage changes, manual logs (added / edited / deleted). */
export function crmActivityTiles(report: CrmMyActivityLike): CrmActivityTile[] {
  return [
    { key: 'calls', value: report.calls, hint: { key: 'crmMyActivity.tile.callsHint', vars: { count: report.people_called } } },
    { key: 'status_changes', value: report.status_changes, hint: { key: 'crmMyActivity.tile.statusChangesHint', vars: {} } },
    {
      key: 'manual_logs',
      value: report.manual_logs,
      hint: {
        key: 'crmMyActivity.tile.manualLogsHint',
        vars: { added: report.manual_logs_added, edited: report.manual_logs_edited, deleted: report.manual_logs_deleted },
      },
    },
  ];
}

/** Whether the person did anything at all in the window. */
export const crmActivityIsEmpty = (report: CrmMyActivityLike): boolean => report.calls + report.status_changes + report.manual_logs === 0;
