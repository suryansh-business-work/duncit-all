import { describe, expect, it } from 'vitest';
import {
  ALL_VENUE_FLOORS,
  inVenueSmartOrder,
  newestVenueStaffTasksFirst,
  VENUE_TABLE_STATUS_ORDER,
  venueTableCameraSaysOccupied,
  venueTablesOnFloor,
  venueTableStatusKey,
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

  it('puts the newest task first without changing the list it was given', () => {
    const tasks = [
      { id: 'old', created_at: '2026-12-17T09:00:00.000Z' },
      { id: 'new', created_at: '2026-12-17T10:00:00.000Z' },
    ];
    expect(newestVenueStaffTasksFirst(tasks).map((row) => row.id)).toEqual(['new', 'old']);
    expect(tasks[0]?.id).toBe('old');
  });
});
