/**
 * Venue Smart's floor plan rules — the tables, their seating status and the
 * staff's open tasks — shared by the Venue Studio app and the Partners portal
 * so both read a table the same way. Framework-free: copy KEYS only, no labels,
 * no colours (each surface draws a status in its own theme).
 *
 * The status words mirror the server enum VenueTableStatus (venueTable.schema.ts).
 * Values that flow back into a GraphQL variable keep the caller's own type: a
 * surface whose codegen emits enums passes its enum values in and gets them back.
 */

/** Mirrors the server enum VenueTableStatus. */
export type VenueSmartTableStatus = 'AVAILABLE' | 'IN_USE' | 'CLEANING' | 'RESERVED';

/** Every seating status, in the order the status switcher shows them. */
export const VENUE_TABLE_STATUS_ORDER: readonly VenueSmartTableStatus[] = ['AVAILABLE', 'IN_USE', 'CLEANING', 'RESERVED'];

/** A status's word, e.g. venueSmartFloor.status.IN_USE → "Occupied". */
export const venueTableStatusKey = (status: VenueSmartTableStatus): string => `venueSmartFloor.status.${status}`;

/**
 * `values` (a surface's own typed values, e.g. its codegen enum's) in the
 * shared `order`; values the order does not name are left out.
 */
export function inVenueSmartOrder<T extends string>(values: readonly T[], order: readonly string[]): T[] {
  return order.flatMap((key) => values.filter((value) => value === key));
}

/** The floor chip that shows every floor. */
export const ALL_VENUE_FLOORS = '';

/** The tables on one floor, or all of them for {@link ALL_VENUE_FLOORS}. */
export function venueTablesOnFloor<T extends { floor: string }>(tables: readonly T[], floor: string): readonly T[] {
  return floor === ALL_VENUE_FLOORS ? tables : tables.filter((table) => table.floor === floor);
}

/**
 * Whether a table card says a camera saw guests: a camera set the table in use
 * and table monitoring is on. A hint only — staff can always change it.
 */
export function venueTableCameraSaysOccupied(
  table: Readonly<{ status: VenueSmartTableStatus; status_source: 'CAMERA' | 'ORDER' | 'STAFF' }>,
  monitoringOn: boolean,
): boolean {
  return monitoringOn && table.status === 'IN_USE' && table.status_source === 'CAMERA';
}

/** How many of these tables are in each status, in the switcher's order — the floor's one-line summary. */
export function venueTableStatusCounts(
  tables: readonly Readonly<{ status: VenueSmartTableStatus }>[],
): { status: VenueSmartTableStatus; count: number }[] {
  return VENUE_TABLE_STATUS_ORDER.map((status) => ({
    status,
    count: tables.filter((table) => table.status === status).length,
  }));
}

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

/**
 * How long a table has been in its status, as copy: "Just now", "12 min",
 * "1 h 5 min" or "2 days". A phone whose clock runs behind reads as just now.
 */
export function venueTableTimeInStatus(changedAt: string, nowMs: number): { key: string; vars: Record<string, number> } {
  const minutes = Math.floor((nowMs - Date.parse(changedAt)) / MINUTE_MS);
  if (Number.isNaN(minutes) || minutes < 1) return { key: 'venueSmartFloor.tables.time.now', vars: {} };
  if (minutes < HOUR_MINUTES) return { key: 'venueSmartFloor.tables.time.minutes', vars: { minutes } };
  if (minutes < DAY_MINUTES) {
    return {
      key: 'venueSmartFloor.tables.time.hours',
      vars: { hours: Math.floor(minutes / HOUR_MINUTES), minutes: minutes % HOUR_MINUTES },
    };
  }
  const days = Math.floor(minutes / DAY_MINUTES);
  return { key: days === 1 ? 'venueSmartFloor.tables.time.day' : 'venueSmartFloor.tables.time.days', vars: { days } };
}

/** The switches of what a table does on its own (the server's VenueTableAutomations). */
export type VenueTableAutomationKey = 'send_paid_to_kitchen' | 'notify_staff' | 'request_cleaning';

/** Each automation with its name and one-line explanation, in the order a table shows them. */
export const VENUE_TABLE_AUTOMATIONS: readonly Readonly<{ key: VenueTableAutomationKey; label: string; hint: string }>[] = [
  { key: 'send_paid_to_kitchen', label: 'venueSmartFloor.automations.kitchen', hint: 'venueSmartFloor.automations.kitchenHint' },
  { key: 'notify_staff', label: 'venueSmartFloor.automations.staff', hint: 'venueSmartFloor.automations.staffHint' },
  { key: 'request_cleaning', label: 'venueSmartFloor.automations.cleaning', hint: 'venueSmartFloor.automations.cleaningHint' },
];

/** How many finished staff tasks the Completed list shows; the server sends the newest first. */
export const VENUE_COMPLETED_TASKS_SHOWN = 20;

/** Open and taken staff tasks, newest first (the server sends the oldest first). */
export function newestVenueStaffTasksFirst<T extends { created_at: string }>(tasks: readonly T[]): T[] {
  return [...tasks].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
