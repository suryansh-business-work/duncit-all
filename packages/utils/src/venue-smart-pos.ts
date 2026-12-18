import { venueTableStatusKey, type VenueSmartTableStatus } from './venue-smart-floor';

/**
 * Venue Smart's counter rules that are not money: how far back the Bills list
 * looks, how a table reads in the table picker, and the bounds a new bill's
 * fields keep. Shared by the Venue Studio app and the web counter (Partners
 * portal, mWeb). Framework-free; a label is built with the surface's own `t`.
 */

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** The most guests on one bill (the server's POS_LIMITS.guests). */
export const VENUE_POS_GUESTS_MAX = 200;
/** The longest order note for the kitchen (POS_LIMITS.note). */
export const VENUE_POS_NOTE_MAX = 300;
/** The longest bill search (POS_LIMITS.search). */
export const VENUE_POS_SEARCH_MAX = 40;
/** Bills read at once (POS_LIMITS.pageSizeMax). */
export const VENUE_POS_BILLS_PAGE = 100;

/** How far back the closed (paid and cancelled) bills go. Open and held ones are always all listed. */
export type VenuePosBillPeriod = 'TODAY' | 'WEEK' | 'MONTH';
export const VENUE_POS_BILL_PERIODS: readonly VenuePosBillPeriod[] = ['TODAY', 'WEEK', 'MONTH'];

const PERIOD_DAYS: Readonly<Record<Exclude<VenuePosBillPeriod, 'TODAY'>, number>> = { WEEK: 7, MONTH: 30 };
const DAY_MS = 24 * 60 * 60 * 1000;

/** A period's words, e.g. "Last 7 days". */
export const venuePosPeriodKey = (period: VenuePosBillPeriod): string => `venueSmartPos.home.period.${period}`;

/** The `since` the bills query takes; null for today, which the server works out in the app's time zone. */
export const venuePosBillsSince = (period: VenuePosBillPeriod, now: Date): string | null =>
  period === 'TODAY' ? null : new Date(now.getTime() - PERIOD_DAYS[period] * DAY_MS).toISOString();

export interface VenuePosTableChoice {
  label: string;
  floor: string;
  seats: number;
  status: VenueSmartTableStatus;
}

/** A table in the picker: "T4 · Ground · 4 seats · Free" (a venue with no floors leaves the floor out). */
export function venuePosTableLabel(t: Translate, table: Readonly<VenuePosTableChoice>): string {
  const vars = {
    table: table.label,
    seats: t('venueSmartFloor.tables.seats', { vars: { count: table.seats } }),
    status: t(venueTableStatusKey(table.status)),
  };
  return table.floor === ''
    ? t('venueSmartPos.newBill.tableChoice', { vars })
    : t('venueSmartPos.newBill.tableChoiceFloor', { vars: { ...vars, floor: table.floor } });
}
