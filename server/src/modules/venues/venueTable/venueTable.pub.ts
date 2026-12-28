import { iso } from '@modules/venues/venueDevice/venueSmart.shared';
import type { StaffTaskKind } from './venueTable.constants';
import type { IVenueStaffTask } from './venueStaffTask.model';
import type { IVenueTable } from './venueTable.model';

type TableRow = Pick<
  IVenueTable,
  | '_id'
  | 'venue_id'
  | 'label'
  | 'area'
  | 'floor'
  | 'seats'
  | 'sort'
  | 'status'
  | 'status_changed_at'
  | 'status_source'
  | 'occupied_since'
  | 'qr_token'
  | 'active'
  | 'automations'
  | 'ai_status_enabled'
>;

/** A table as the floor plan, the table page and the register see it. */
export const toTablePub = (table: TableRow, openTasks: readonly StaffTaskKind[] = []) => ({
  id: table._id.toHexString(),
  venue_id: table.venue_id.toHexString(),
  label: table.label,
  area: table.area,
  floor: table.floor,
  seats: table.seats,
  sort: table.sort,
  status: table.status,
  status_changed_at: table.status_changed_at.toISOString(),
  status_source: table.status_source,
  occupied_since: iso(table.occupied_since),
  qr_token: table.qr_token,
  active: table.active,
  automations: {
    send_paid_to_kitchen: table.automations.send_paid_to_kitchen,
    notify_staff: table.automations.notify_staff,
    request_cleaning: table.automations.request_cleaning,
  },
  // Read lean, a table from before the switch has no value: it is on.
  ai_status_enabled: table.ai_status_enabled !== false,
  open_tasks: [...openTasks],
});

type TaskRow = Pick<
  IVenueStaffTask,
  '_id' | 'venue_id' | 'table_id' | 'table_label' | 'kind' | 'status' | 'source' | 'accepted_by' | 'accepted_at' | 'done_by' | 'done_at' | 'created_at'
>;

export const toTaskPub = (task: TaskRow) => ({
  id: task._id.toHexString(),
  venue_id: task.venue_id.toHexString(),
  table_id: task.table_id.toHexString(),
  table_label: task.table_label,
  kind: task.kind,
  status: task.status,
  source: task.source,
  accepted_by: task.accepted_by,
  accepted_at: iso(task.accepted_at),
  done_by: task.done_by,
  done_at: iso(task.done_at),
  created_at: task.created_at.toISOString(),
});
