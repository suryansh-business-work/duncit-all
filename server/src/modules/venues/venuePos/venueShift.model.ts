import { Schema, model, type Document, type Types } from 'mongoose';
import { POS_SHIFT_STATUSES, type PosShiftStatus } from './venuePos.constants';

/**
 * One cashier's time on one register, from the opening float to the count.
 * The figures written at close are computed from the database at that moment
 * (venueShift.service), never taken from the register: the register sends
 * only the cash it counted.
 */
export interface IVenueShiftTotals {
  upi_paise: number;
  cash_paise: number;
  card_paise: number;
  total_paise: number;
  cash_refunds_paise: number;
  upi_refunds_paise: number;
}

export interface IVenueShift extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  register_id: Types.ObjectId;
  cashier_staff_id: Types.ObjectId | null;
  status: PosShiftStatus;
  opening_cash_paise: number;
  opened_at: Date;
  opened_by: string;
  /** The open request's own id — a retried open returns this shift. */
  open_op_id: string;
  closed_at: Date | null;
  closed_by: string;
  counted_cash_paise: number | null;
  expected_cash_paise: number | null;
  difference_paise: number | null;
  totals: IVenueShiftTotals | null;
  order_count: number;
  /** UPI payments still waiting when the shift closed — they land later and are not in `totals`. */
  pending_upi_at_close: number;
  /** The register said it still held sales it had not synced. A warning, never a refusal. */
  unsynced_offline_at_close: number;
  close_note: string;
  created_at: Date;
  updated_at: Date;
}

const totalsSchema = new Schema<IVenueShiftTotals>(
  {
    upi_paise: { type: Number, required: true },
    cash_paise: { type: Number, required: true },
    card_paise: { type: Number, required: true },
    total_paise: { type: Number, required: true },
    cash_refunds_paise: { type: Number, required: true },
    upi_refunds_paise: { type: Number, required: true },
  },
  { _id: false }
);

const venueShiftSchema = new Schema<IVenueShift>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    register_id: { type: Schema.Types.ObjectId, ref: 'VenueRegister', required: true },
    cashier_staff_id: { type: Schema.Types.ObjectId, ref: 'VenueStaff', default: null },
    status: { type: String, enum: POS_SHIFT_STATUSES, default: 'OPEN' },
    opening_cash_paise: { type: Number, required: true, min: 0 },
    opened_at: { type: Date, required: true },
    opened_by: { type: String, default: '' },
    open_op_id: { type: String, required: true },
    closed_at: { type: Date, default: null },
    closed_by: { type: String, default: '' },
    counted_cash_paise: { type: Number, default: null, min: 0 },
    expected_cash_paise: { type: Number, default: null },
    difference_paise: { type: Number, default: null },
    totals: { type: totalsSchema, default: null },
    order_count: { type: Number, default: 0, min: 0 },
    pending_upi_at_close: { type: Number, default: 0, min: 0 },
    unsynced_offline_at_close: { type: Number, default: 0, min: 0 },
    close_note: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_shifts' }
);

// ONE open shift per register: the database refuses a second, whatever two tills race.
venueShiftSchema.index({ register_id: 1 }, { unique: true, partialFilterExpression: { status: 'OPEN' }, name: 'one_open_shift_per_register' });
// A register's shifts, newest first (the last closing count is the next opening float).
venueShiftSchema.index({ register_id: 1, opened_at: -1 });
// A venue's shifts, newest first.
venueShiftSchema.index({ venue_id: 1, opened_at: -1 });

export const VenueShiftModel = model<IVenueShift>('VenueShift', venueShiftSchema);
