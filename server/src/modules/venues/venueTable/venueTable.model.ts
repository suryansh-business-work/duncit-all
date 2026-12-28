import crypto from 'node:crypto';
import { Schema, model, type Document, type Types } from 'mongoose';
import {
  TABLE_LABEL_MAX,
  TABLE_SEATS_MAX,
  TABLE_SEATS_MIN,
  TABLE_SORT_MAX,
  TABLE_STATUSES,
  TABLE_STATUS_SOURCES,
  TABLE_TEXT_MAX,
  type TableStatus,
  type TableStatusSource,
} from './venueTable.constants';

/**
 * One table on a venue's floor plan. Its seating status is about people at the
 * table only: changing it never touches an order or a payment.
 */
export interface TableAutomations {
  send_paid_to_kitchen: boolean;
  notify_staff: boolean;
  request_cleaning: boolean;
}

export interface IVenueTable extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  label: string;
  /** The label in lower case: what "unique per venue" compares. */
  label_key: string;
  area: string;
  floor: string;
  seats: number;
  sort: number;
  status: TableStatus;
  status_changed_at: Date;
  status_source: TableStatusSource;
  occupied_since: Date | null;
  /** Random and unguessable; the table's QR sticker carries it. Rotating it retires printed stickers. */
  qr_token: string;
  /** False once deleted. A deleted table keeps its history. */
  active: boolean;
  automations: TableAutomations;
  /** Off: a table camera never moves this table. */
  ai_status_enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

const venueTableSchema = new Schema<IVenueTable>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    label: { type: String, required: true, trim: true, maxlength: TABLE_LABEL_MAX },
    label_key: { type: String, required: true },
    area: { type: String, default: '', trim: true, maxlength: TABLE_TEXT_MAX },
    floor: { type: String, default: '', trim: true, maxlength: TABLE_TEXT_MAX },
    seats: { type: Number, required: true, min: TABLE_SEATS_MIN, max: TABLE_SEATS_MAX },
    sort: { type: Number, default: 0, min: 0, max: TABLE_SORT_MAX },
    status: { type: String, enum: TABLE_STATUSES, default: 'AVAILABLE' },
    status_changed_at: { type: Date, default: () => new Date() },
    status_source: { type: String, enum: TABLE_STATUS_SOURCES, default: 'STAFF' },
    occupied_since: { type: Date, default: null },
    qr_token: { type: String, required: true },
    active: { type: Boolean, default: true },
    automations: {
      send_paid_to_kitchen: { type: Boolean, default: true },
      notify_staff: { type: Boolean, default: true },
      request_cleaning: { type: Boolean, default: true },
    },
    ai_status_enabled: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_tables' }
);

// The floor plan: a venue's live tables, a floor at a time, in the owner's order.
venueTableSchema.index({ venue_id: 1, active: 1, floor: 1, sort: 1 }, { name: 'venue_tables_floor' });
// One live table per label per venue.
venueTableSchema.index(
  { venue_id: 1, label_key: 1 },
  { unique: true, partialFilterExpression: { active: true }, name: 'venue_tables_label' }
);
// A guest's QR opens exactly one table.
venueTableSchema.index({ qr_token: 1 }, { unique: true, name: 'venue_tables_qr' });

/** What a table's QR sticker carries: random, so it cannot be guessed. */
export const newQrToken = () => crypto.randomBytes(18).toString('base64url');

export const VenueTableModel = model<IVenueTable>('VenueTable', venueTableSchema);
