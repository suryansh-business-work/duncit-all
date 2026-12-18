import { VenueSmartTables } from '../../src/tables';
import { makeHost, mountFloor, q, VENUE } from '../common/floor';

/** A table on the ground floor, free, as the server lists it. */
export const table = (over: Record<string, unknown> = {}) => ({
  id: 't-1',
  label: 'T1',
  area: 'Window',
  floor: 'Ground',
  seats: 4,
  status: 'AVAILABLE',
  status_changed_at: new Date().toISOString(),
  status_source: 'STAFF',
  ...over,
});

export const plan = (tables = [table()], floors = ['Ground']) => q({ venueTables: { floors, tables } });

/** A guest calling for staff from T1. */
export const task = (over: Record<string, unknown> = {}) => ({
  id: 'task-1',
  table_label: 'T1',
  kind: 'SERVICE_CALL',
  status: 'OPEN',
  accepted_by: null,
  created_at: '2026-12-17T08:00:00.000Z',
  ...over,
});

export const tasks = (list = [task()]) => q({ venueStaffTasks: { tasks: list } });

/** A call Ravi answered at T1. */
export const doneTask = (over: Record<string, unknown> = {}) => ({
  id: 'done-1',
  table_label: 'T1',
  kind: 'SERVICE_CALL',
  done_by: 'Ravi',
  done_at: '2026-12-17T09:00:00.000Z',
  ...over,
});

export const doneTasks = (list = [doneTask()]) => q({ venueStaffTasks: { tasks: list } });

/** The tables tool for the venue, with a host a test can read. */
export const mountTables = (options: Parameters<typeof mountFloor>[1] = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartTables venueId={VENUE} {...host} />, options);
  return host;
};
