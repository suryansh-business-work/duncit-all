import { Schema, model, type Document, type Types } from 'mongoose';
import {
  TABLE_EVENT_KINDS,
  TABLE_EVENT_TTL_SECONDS,
  TABLE_STATUSES,
  type TableEventKind,
  type TableStatus,
} from './venueTable.constants';

/** One line of a table's history: a status change, a camera seeing the seats fill or empty, a QR opened, a staff call. */
export interface IVenueTableEvent extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  table_id: Types.ObjectId;
  kind: TableEventKind;
  from_status: TableStatus | null;
  to_status: TableStatus | null;
  /** STAFF, CAMERA, ORDER or GUEST. */
  source: string;
  /** "Owner", a device's name, or "Guest". */
  actor_label: string;
  /** How long the table was in use, on the row that ends a stay; null otherwise. */
  stay_minutes: number | null;
  /** Rows that must be written once only (a QR opened in a time bucket) carry a key. */
  dedupe_key?: string;
  at: Date;
}

const eventSchema = new Schema<IVenueTableEvent>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    table_id: { type: Schema.Types.ObjectId, ref: 'VenueTable', required: true },
    kind: { type: String, enum: TABLE_EVENT_KINDS, required: true },
    from_status: { type: String, enum: [...TABLE_STATUSES, null], default: null },
    to_status: { type: String, enum: [...TABLE_STATUSES, null], default: null },
    source: { type: String, default: 'STAFF' },
    actor_label: { type: String, default: '' },
    stay_minutes: { type: Number, default: null },
    dedupe_key: { type: String },
    at: { type: Date, required: true },
  },
  { collection: 'venue_table_events', versionKey: false }
);

// A table's history, newest first.
eventSchema.index({ table_id: 1, at: -1 }, { name: 'venue_table_events_table' });
// A venue's stays in a range (average stay).
eventSchema.index({ venue_id: 1, at: 1, stay_minutes: 1 }, { name: 'venue_table_events_stays' });
eventSchema.index({ dedupe_key: 1 }, { unique: true, partialFilterExpression: { dedupe_key: { $type: 'string' } }, name: 'venue_table_events_once' });
eventSchema.index({ at: 1 }, { expireAfterSeconds: TABLE_EVENT_TTL_SECONDS, name: 'venue_table_events_ttl' });

export const VenueTableEventModel = model<IVenueTableEvent>('VenueTableEvent', eventSchema);
