import { describe, expect, it } from 'vitest';
import { VENUE_POS_BILL_PERIODS, venuePosBillsSince, venuePosPeriodKey, venuePosTableLabel } from '../src/venue-smart-pos';

const t = (key: string, options?: { vars: Record<string, string | number> }) => `${key}(${Object.values(options?.vars ?? {}).join('|')})`;

describe('the bills a counter lists', () => {
  it('leaves today to the server and reaches 7 or 30 days back for an older bill', () => {
    const now = new Date('2026-12-18T10:00:00.000Z');
    expect(VENUE_POS_BILL_PERIODS.map((period) => venuePosBillsSince(period, now))).toEqual([null, '2026-12-11T10:00:00.000Z', '2026-11-18T10:00:00.000Z']);
    expect(venuePosPeriodKey('WEEK')).toBe('venueSmartPos.home.period.WEEK');
  });
});

describe('a table in the picker', () => {
  it('says its floor, seats and status, and leaves out a floor it does not have', () => {
    const table = { label: 'T4', floor: 'Ground', seats: 4, status: 'AVAILABLE' as const };
    expect(venuePosTableLabel(t, table)).toBe('venueSmartPos.newBill.tableChoiceFloor(T4|venueSmartFloor.tables.seats(4)|venueSmartFloor.status.AVAILABLE()|Ground)');
    expect(venuePosTableLabel(t, { ...table, floor: '' })).toBe('venueSmartPos.newBill.tableChoice(T4|venueSmartFloor.tables.seats(4)|venueSmartFloor.status.AVAILABLE())');
  });
});
