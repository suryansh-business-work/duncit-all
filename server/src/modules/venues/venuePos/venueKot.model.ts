import { Schema, model, type Document, type Types } from 'mongoose';
import { POS_KOT_STATUSES, POS_STATIONS, type PosKotStatus, type PosOrderType, type PosStation } from './venuePos.constants';

/**
 * A kitchen order ticket: the lines of one bill sent to one station (BAR or
 * KITCHEN) at one time, numbered per venue ("KOT 061"). Its `_id` is chosen
 * BEFORE it is written and stamped on the bill's lines first, so a resend
 * finds those lines already sent and never prints a second ticket for them.
 */
export interface IKotLine {
  line_id: Types.ObjectId;
  name: string;
  size: string;
  modifiers: string[];
  note: string;
  qty: number;
}

export interface IVenueKot extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  order_id: Types.ObjectId;
  order_no: string;
  order_type: PosOrderType;
  table_label: string;
  station: PosStation;
  kot_no: string;
  lines: IKotLine[];
  /** The bill's note for the kitchen; it follows the bill until the ticket is ready. */
  note: string;
  status: PosKotStatus;
  sent_at: Date;
  preparing_at: Date | null;
  ready_at: Date | null;
  served_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const kotLineSchema = new Schema<IKotLine>(
  {
    line_id: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    size: { type: String, default: '' },
    modifiers: { type: [String], default: [] },
    note: { type: String, default: '' },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const venueKotSchema = new Schema<IVenueKot>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    order_id: { type: Schema.Types.ObjectId, ref: 'VenuePosOrder', required: true },
    order_no: { type: String, required: true },
    order_type: { type: String, required: true },
    table_label: { type: String, default: '' },
    station: { type: String, enum: POS_STATIONS, required: true },
    kot_no: { type: String, required: true },
    lines: { type: [kotLineSchema], default: [] },
    note: { type: String, default: '' },
    status: { type: String, enum: POS_KOT_STATUSES, default: 'NEW' },
    sent_at: { type: Date, required: true },
    preparing_at: { type: Date, default: null },
    ready_at: { type: Date, default: null },
    served_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_kots' }
);

// The kitchen board: a venue's tickets by status, oldest first.
venueKotSchema.index({ venue_id: 1, status: 1, sent_at: 1 });
// A bill's tickets (reprint, merge).
venueKotSchema.index({ order_id: 1 });
venueKotSchema.index({ venue_id: 1, kot_no: 1 }, { unique: true });

export const VenueKotModel = model<IVenueKot>('VenueKot', venueKotSchema);
