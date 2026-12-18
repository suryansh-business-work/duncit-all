import { describe, expect, it } from 'vitest';
import { FOOD_ORDER_LIMITS } from '../src/venue-food';
import {
  CALL_VENUE_STAFF_MUTATION,
  FOOD_TABLE_PARAM,
  FOOD_TABLE_QR_PARAM,
  VENUE_TABLE_BY_QR_QUERY,
  VENUE_TABLE_STICKERS_QUERY,
  canCallVenueStaff,
  foodTableFromParam,
  foodTableQrFromParam,
  foodTablesFromCount,
  foodTablesText,
  isFoodTableTooLong,
  parseFoodTables,
  staffCallErrorKey,
  staffCallResultKey,
} from '../src/venue-food-tables';

const MAX = FOOD_ORDER_LIMITS.tableMax;

describe('calling a staff member from a table’s sticker', () => {
  const table = { venue_id: 'v1', table_label: 'T4', can_call_staff: true };

  it('reads the sticker’s token: the first one, trimmed and cut, blank when there is none', () => {
    expect(FOOD_TABLE_QR_PARAM).toBe('qr');
    expect(foodTableQrFromParam(' abc123 ')).toBe('abc123');
    expect(foodTableQrFromParam(['one', 'two'])).toBe('one');
    expect(foodTableQrFromParam('x'.repeat(80))).toHaveLength(64);
    expect(foodTableQrFromParam(undefined)).toBe('');
  });

  it('asks the server for the table and the call by its token', () => {
    expect(VENUE_TABLE_BY_QR_QUERY).toContain('venueTableByQr(qr_token: $qrToken)');
    expect(CALL_VENUE_STAFF_MUTATION).toContain('callVenueStaff(qr_token: $qrToken)');
  });

  it('offers the call only for a working sticker of this venue whose table takes calls', () => {
    expect(canCallVenueStaff(table, 'v1')).toBe(true);
    expect(canCallVenueStaff(table, 'v2')).toBe(false);
    expect(canCallVenueStaff({ ...table, can_call_staff: false }, 'v1')).toBe(false);
    expect(canCallVenueStaff(null, 'v1')).toBe(false);
    expect(canCallVenueStaff(undefined, 'v1')).toBe(false);
  });

  it('says whether the call is new or staff already know', () => {
    expect(staffCallResultKey({ called: true, already_called: false })).toBe('mweb.venueFood.callStaff.sent');
    expect(staffCallResultKey({ called: true, already_called: true })).toBe('mweb.venueFood.callStaff.already');
  });

  it('words each refusal, and anything unknown as a call that did not go through', () => {
    expect(staffCallErrorKey('RATE_LIMITED')).toBe('mweb.venueFood.callStaff.tooMany');
    expect(staffCallErrorKey('VENUE_STAFF_CALL_OFF')).toBe('mweb.venueFood.callStaff.off');
    expect(staffCallErrorKey('FEATURE_DISABLED')).toBe('mweb.venueFood.callStaff.off');
    expect(staffCallErrorKey('NOT_FOUND')).toBe('mweb.venueFood.callStaff.invalid');
    expect(staffCallErrorKey('INTERNAL_SERVER_ERROR')).toBe('mweb.venueFood.callStaff.failed');
    expect(staffCallErrorKey(undefined)).toBe('mweb.venueFood.callStaff.failed');
    expect(staffCallErrorKey(null)).toBe('mweb.venueFood.callStaff.failed');
  });
});

describe('foodTableFromParam', () => {
  it('reads the table a sticker link names, trimmed', () => {
    expect(FOOD_TABLE_PARAM).toBe('table');
    expect(foodTableFromParam('  Patio 2 ')).toBe('Patio 2');
  });

  it('takes the first value of a repeated parameter', () => {
    expect(foodTableFromParam(['T4', 'T9'])).toBe('T4');
  });

  it('cuts a label to the checkout field limit', () => {
    expect(foodTableFromParam('x'.repeat(MAX + 10))).toBe('x'.repeat(MAX));
  });

  it('answers blank for a missing or non-text value', () => {
    expect(foodTableFromParam(undefined)).toBe('');
    expect(foodTableFromParam(null)).toBe('');
    expect(foodTableFromParam(7)).toBe('');
    expect(foodTableFromParam([])).toBe('');
    expect(foodTableFromParam([3])).toBe('');
  });
});

describe('parseFoodTables', () => {
  it('splits on commas and new lines, trims and drops blanks', () => {
    expect(parseFoodTables('1, 2,  Patio\n\nRoof ,')).toEqual(['1', '2', 'Patio', 'Roof']);
    expect(parseFoodTables('A\r\nB')).toEqual(['A', 'B']);
  });

  it('keeps a repeated label once, ignoring case, in its first spelling', () => {
    expect(parseFoodTables('Patio, patio, PATIO, 1, 1')).toEqual(['Patio', '1']);
  });

  it('answers no tables for blank text', () => {
    expect(parseFoodTables('')).toEqual([]);
    expect(parseFoodTables(' , \n ')).toEqual([]);
  });
});

describe('foodTablesText', () => {
  it('joins the labels as the field shows them', () => {
    expect(foodTablesText(['1', '2', 'Patio'])).toBe('1, 2, Patio');
  });

  it('is blank for none', () => {
    expect(foodTablesText([])).toBe('');
    expect(foodTablesText(null)).toBe('');
    expect(foodTablesText(undefined)).toBe('');
  });

  it('round-trips through parseFoodTables', () => {
    expect(parseFoodTables(foodTablesText(['1', 'Patio']))).toEqual(['1', 'Patio']);
  });
});

describe('foodTablesFromCount', () => {
  it('numbers the tables from 1', () => {
    expect(foodTablesFromCount(3, 50)).toBe('1, 2, 3');
  });

  it('stops at the venue table limit', () => {
    expect(foodTablesFromCount(10, 4)).toBe('1, 2, 3, 4');
  });

  it('drops a fraction and lists nothing for zero or a negative count', () => {
    expect(foodTablesFromCount(2.9, 50)).toBe('1, 2');
    expect(foodTablesFromCount(0, 50)).toBe('');
    expect(foodTablesFromCount(-3, 50)).toBe('');
  });
});

describe('isFoodTableTooLong', () => {
  it('refuses a label longer than the checkout field holds, and only that', () => {
    expect(isFoodTableTooLong('x'.repeat(MAX))).toBe(false);
    expect(isFoodTableTooLong('x'.repeat(MAX + 1))).toBe(true);
    expect(isFoodTableTooLong('')).toBe(false);
  });
});

describe('VENUE_TABLE_STICKERS_QUERY', () => {
  it('asks for every sticker of one venue in one PDF with its headings', () => {
    expect(VENUE_TABLE_STICKERS_QUERY).toContain(
      'myVenueTableStickersPdfBase64(venue_id: $venueId, headline: $headline, table_heading: $tableHeading)',
    );
    expect(VENUE_TABLE_STICKERS_QUERY).toContain('query MyVenueTableStickers($venueId: ID!, $headline: String!, $tableHeading: String!)');
  });
});
