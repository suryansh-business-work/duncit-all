import { FOOD_ORDER_LIMITS } from './venue-food';

/**
 * A cafe's tables and their QR stickers (rules 27/40) — the owner lists the
 * tables, the server prints one sticker per table, and each sticker's QR opens
 * the menu with `?table=<label>` so the guest's checkout starts with the table
 * filled in. One contract for the owner's editors (Partners, Venues console,
 * mWeb studio, native desk) and the guest's checkout (mWeb + native).
 */

/** The query parameter a table sticker's QR carries. The server's FOOD_TABLE_PARAM mirrors it. */
export const FOOD_TABLE_PARAM = 'table';

/**
 * The table a guest's link names, cleaned for the checkout's table field: the
 * first value, trimmed, cut to the field's own limit. '' when there is none.
 */
export function foodTableFromParam(raw: unknown): string {
  const value: unknown = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim().slice(0, FOOD_ORDER_LIMITS.tableMax) : '';
}

/**
 * The owner's typed table list ("1, 2, Patio") as labels: split on commas and
 * new lines, trimmed, blanks dropped, repeats (ignoring case) kept once.
 */
export function parseFoodTables(text: string): string[] {
  const seen = new Set<string>();
  const tables: string[] = [];
  for (const part of text.split('\n').join(',').split(',')) {
    const label = part.trim();
    const key = label.toLowerCase();
    if (label && !seen.has(key)) {
      seen.add(key);
      tables.push(label);
    }
  }
  return tables;
}

/** The labels as the owner's field shows them. */
export const foodTablesText = (tables: readonly string[] | null | undefined): string => (tables ?? []).join(', ');

/** "Number of tables: 12" as the field text "1, 2, …, 12" — the quick way to list a numbered floor. */
export function foodTablesFromCount(count: number, limit: number): string {
  const total = Math.min(Math.max(0, Math.floor(count)), limit);
  return foodTablesText(Array.from({ length: total }, (_, index) => String(index + 1)));
}

/**
 * The query parameter a Venue Smart table sticker carries beside the label: the
 * table's own token (the server's TABLE_QR_PARAM), which lets the guest call a
 * staff member. Stickers printed from the plain table list have no token.
 */
export const FOOD_TABLE_QR_PARAM = 'qr';

/** No table token is longer than this; anything after it is not ours to send. */
const FOOD_TABLE_QR_MAX = 64;

/** The table token a guest's link carries: the first value, trimmed and cut. '' when there is none. */
export function foodTableQrFromParam(raw: unknown): string {
  const value: unknown = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim().slice(0, FOOD_TABLE_QR_MAX) : '';
}

/** What a table token names, or null for a sticker that no longer works. */
export interface VenueTableByQr {
  venue_id: string;
  table_label: string;
  can_call_staff: boolean;
}

export const VENUE_TABLE_BY_QR_QUERY = /* GraphQL */ `
  query VenueTableByQr($qrToken: String!) {
    venueTableByQr(qr_token: $qrToken) {
      venue_id
      table_label
      can_call_staff
    }
  }
`;

/** What a guest's staff call answered. */
export interface VenueStaffCallResult {
  called: boolean;
  /** A call for this table was already waiting for staff. */
  already_called: boolean;
}

export const CALL_VENUE_STAFF_MUTATION = /* GraphQL */ `
  mutation CallVenueStaff($qrToken: String!) {
    callVenueStaff(qr_token: $qrToken) {
      called
      already_called
    }
  }
`;

/**
 * Whether the menu page offers "Call a staff member": the sticker works, it is
 * this venue's, and the table takes calls (the server's answer is the gate).
 */
export const canCallVenueStaff = (table: Readonly<VenueTableByQr> | null | undefined, venueId: string): table is VenueTableByQr =>
  table?.venue_id === venueId && table.can_call_staff;

/** What the guest reads after a call went through. */
export const staffCallResultKey = (result: Readonly<VenueStaffCallResult>): string =>
  result.already_called ? 'mweb.venueFood.callStaff.already' : 'mweb.venueFood.callStaff.sent';

const STAFF_CALL_ERROR_KEYS: Readonly<Record<string, string>> = {
  RATE_LIMITED: 'mweb.venueFood.callStaff.tooMany',
  VENUE_STAFF_CALL_OFF: 'mweb.venueFood.callStaff.off',
  FEATURE_DISABLED: 'mweb.venueFood.callStaff.off',
  NOT_FOUND: 'mweb.venueFood.callStaff.invalid',
  BAD_USER_INPUT: 'mweb.venueFood.callStaff.invalid',
};

/** What the guest reads when a call did not go through, by the server's error code. */
export const staffCallErrorKey = (code: string | null | undefined): string =>
  STAFF_CALL_ERROR_KEYS[code ?? ''] ?? 'mweb.venueFood.callStaff.failed';

/** A table label longer than the checkout field holds — the form refuses it. */
export const isFoodTableTooLong = (label: string): boolean => label.length > FOOD_ORDER_LIMITS.tableMax;

/** Every table's QR sticker in one PDF (owner, or a Venues console editor). */
export const VENUE_TABLE_STICKERS_QUERY = /* GraphQL */ `
  query MyVenueTableStickers($venueId: ID!, $headline: String!, $tableHeading: String!) {
    myVenueTableStickersPdfBase64(venue_id: $venueId, headline: $headline, table_heading: $tableHeading)
  }
`;
