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

/** Open and taken staff tasks, newest first (the server sends the oldest first). */
export function newestVenueStaffTasksFirst<T extends { created_at: string }>(tasks: readonly T[]): T[] {
  return [...tasks].sort((a, b) => b.created_at.localeCompare(a.created_at));
}
