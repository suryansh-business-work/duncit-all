import { Schema, model, type Document, type Types } from 'mongoose';
import {
  STAFF_TASK_KINDS,
  STAFF_TASK_SOURCES,
  STAFF_TASK_STATUSES,
  type StaffTaskKind,
  type StaffTaskSource,
  type StaffTaskStatus,
} from './venueTable.constants';

/**
 * Something a table needs from the staff: a guest pressed "Call a staff
 * member", or the table needs clearing. At most one open task per table and
 * kind — the database refuses a second, so a guest pressing twice raises one.
 */
export interface IVenueStaffTask extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  table_id: Types.ObjectId;
  /** The table's label when the task was raised, for the list. */
  table_label: string;
  kind: StaffTaskKind;
  status: StaffTaskStatus;
  /** True until DONE: what the one-open-task rule keys on. */
  open: boolean;
  source: StaffTaskSource;
  accepted_by: string;
  accepted_at: Date | null;
  done_by: string;
  done_at: Date | null;
  created_at: Date;
}

const taskSchema = new Schema<IVenueStaffTask>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    table_id: { type: Schema.Types.ObjectId, ref: 'VenueTable', required: true },
    table_label: { type: String, default: '' },
    kind: { type: String, enum: STAFF_TASK_KINDS, required: true },
    status: { type: String, enum: STAFF_TASK_STATUSES, default: 'OPEN' },
    open: { type: Boolean, default: true },
    source: { type: String, enum: STAFF_TASK_SOURCES, required: true },
    accepted_by: { type: String, default: '' },
    accepted_at: { type: Date, default: null },
    done_by: { type: String, default: '' },
    done_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'venue_staff_tasks' }
);

taskSchema.index({ table_id: 1, kind: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'venue_staff_task_open' });
// The task list: a venue's tasks of one status, oldest first.
taskSchema.index({ venue_id: 1, status: 1, created_at: 1 }, { name: 'venue_staff_task_list' });
// Done today, for the counts.
taskSchema.index({ venue_id: 1, done_at: 1 }, { name: 'venue_staff_task_done' });

export const VenueStaffTaskModel = model<IVenueStaffTask>('VenueStaffTask', taskSchema);
