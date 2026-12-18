import { describe, expect, it } from 'vitest';
import {
  ALL_VENUE_FLOORS,
  inVenueSmartOrder,
  newestVenueStaffTasksFirst,
  VENUE_COMPLETED_TASKS_SHOWN,
  VENUE_TABLE_AUTOMATIONS,
  VENUE_TABLE_STATUS_ORDER,
  venueTableCameraSaysOccupied,
  venueTablesOnFloor,
  venueTableStatusCounts,
  venueTableStatusKey,
  venueTableTimeInStatus,
} from '../src/venue-smart-floor';

const table = (id: string, floor: string) => ({ id, floor });

describe('venue smart floor plan', () => {
  it('names each status by its copy key and offers them free, occupied, cleaning, reserved', () => {
    expect(venueTableStatusKey('IN_USE')).toBe('venueSmartFloor.status.IN_USE');
    expect(VENUE_TABLE_STATUS_ORDER).toEqual(['AVAILABLE', 'IN_USE', 'CLEANING', 'RESERVED']);
  });

  it('puts a surface’s own values in the shared order and leaves out the ones it does not name', () => {
    expect(inVenueSmartOrder(['RESERVED', 'CLEANING', 'AVAILABLE', 'IN_USE', 'OTHER'], VENUE_TABLE_STATUS_ORDER)).toEqual([
      'AVAILABLE',
      'IN_USE',
      'CLEANING',
      'RESERVED',
    ]);
    expect(inVenueSmartOrder(['B'], ['A', 'B'])).toEqual(['B']);
  });

  it('shows every table for All and only that floor’s tables otherwise', () => {
    const tables = [table('a', 'Ground'), table('b', 'Roof')];
    expect(venueTablesOnFloor(tables, ALL_VENUE_FLOORS)).toBe(tables);
    expect(venueTablesOnFloor(tables, 'Roof').map((row) => row.id)).toEqual(['b']);
    expect(venueTablesOnFloor(tables, 'Basement')).toEqual([]);
  });

  it('says a camera saw guests only for a camera-set occupied table with monitoring on', () => {
    const byCamera = { status: 'IN_USE', status_source: 'CAMERA' } as const;
    expect(venueTableCameraSaysOccupied(byCamera, true)).toBe(true);
    expect(venueTableCameraSaysOccupied(byCamera, false)).toBe(false);
    expect(venueTableCameraSaysOccupied({ ...byCamera, status_source: 'STAFF' }, true)).toBe(false);
    expect(venueTableCameraSaysOccupied({ ...byCamera, status: 'CLEANING' }, true)).toBe(false);
  });

  it('counts the tables in every status, the empty ones too', () => {
    expect(venueTableStatusCounts([{ status: 'CLEANING' }, { status: 'AVAILABLE' }, { status: 'CLEANING' }])).toEqual([
      { status: 'AVAILABLE', count: 1 },
      { status: 'IN_USE', count: 0 },
      { status: 'CLEANING', count: 2 },
      { status: 'RESERVED', count: 0 },
    ]);
  });

  it('says how long a table has been in its status, in the largest unit that helps', () => {
    const now = Date.parse('2026-12-18T12:00:00.000Z');
    const ago = (minutes: number) => venueTableTimeInStatus(new Date(now - minutes * 60_000).toISOString(), now);
    expect(ago(0.9)).toEqual({ key: 'venueSmartFloor.tables.time.now', vars: {} });
    expect(ago(1)).toEqual({ key: 'venueSmartFloor.tables.time.minutes', vars: { minutes: 1 } });
    expect(ago(59)).toEqual({ key: 'venueSmartFloor.tables.time.minutes', vars: { minutes: 59 } });
    expect(ago(65)).toEqual({ key: 'venueSmartFloor.tables.time.hours', vars: { hours: 1, minutes: 5 } });
    expect(ago(24 * 60)).toEqual({ key: 'venueSmartFloor.tables.time.day', vars: { days: 1 } });
    expect(ago(50 * 60)).toEqual({ key: 'venueSmartFloor.tables.time.days', vars: { days: 2 } });
  });

  it('reads a clock that runs behind, or an unreadable time, as just now', () => {
    const now = Date.parse('2026-12-18T12:00:00.000Z');
    expect(venueTableTimeInStatus('2026-12-18T12:10:00.000Z', now).key).toBe('venueSmartFloor.tables.time.now');
    expect(venueTableTimeInStatus('not a date', now).key).toBe('venueSmartFloor.tables.time.now');
  });

  it('names the three things a table does on its own, each with an explanation', () => {
    expect(VENUE_TABLE_AUTOMATIONS.map((row) => row.key)).toEqual(['send_paid_to_kitchen', 'notify_staff', 'request_cleaning']);
    for (const row of VENUE_TABLE_AUTOMATIONS) expect(row.hint).toBe(`${row.label}Hint`);
  });

  it('keeps the Completed list short', () => {
    expect(VENUE_COMPLETED_TASKS_SHOWN).toBe(20);
  });

  it('puts the newest task first without changing the list it was given', () => {
    const tasks = [
      { id: 'old', created_at: '2026-12-17T09:00:00.000Z' },
      { id: 'new', created_at: '2026-12-17T10:00:00.000Z' },
    ];
    expect(newestVenueStaffTasksFirst(tasks).map((row) => row.id)).toEqual(['new', 'old']);
    expect(tasks[0]?.id).toBe('old');
  });
});
