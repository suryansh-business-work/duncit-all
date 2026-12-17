import { Schema, model, type Document, type Types } from 'mongoose';
import { POS_LIMITS, POS_PRINTER_TYPES, POS_PRINTER_WIDTHS, POS_STATIONS, type PosStation } from './venuePos.constants';

/**
 * One till: a name ("Register 01"), where it stands ("Front counter"), the
 * REGISTER device that runs it, and how it works. A shift is opened and closed
 * on a register, and every bill and payment names the register it was rung on.
 */
export interface IVenueRegisterSettings {
  /** Discounts, voids and refunds on this register need a manager's PIN. */
  manager_approval: boolean;
  barcode_scanner: boolean;
  receipt_printer: { type: (typeof POS_PRINTER_TYPES)[number]; width: (typeof POS_PRINTER_WIDTHS)[number]; name: string } | null;
  card_terminal: { label: string; paired: boolean } | null;
  print_receipt_after_payment: boolean;
  /** The stations this register sends tickets to. */
  kitchen_stations: PosStation[];
}

export interface IVenueRegister extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  name: string;
  location: string;
  /** The REGISTER device bound to this till; null until one is. */
  device_id: Types.ObjectId | null;
  settings: IVenueRegisterSettings;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const settingsSchema = new Schema<IVenueRegisterSettings>(
  {
    manager_approval: { type: Boolean, default: true },
    barcode_scanner: { type: Boolean, default: false },
    receipt_printer: {
      type: new Schema(
        {
          type: { type: String, enum: POS_PRINTER_TYPES, required: true },
          width: { type: Number, enum: POS_PRINTER_WIDTHS, required: true },
          name: { type: String, default: '', trim: true, maxlength: POS_LIMITS.printerName },
        },
        { _id: false }
      ),
      default: null,
    },
    card_terminal: {
      type: new Schema(
        { label: { type: String, default: '', trim: true, maxlength: POS_LIMITS.cardLabel }, paired: { type: Boolean, default: false } },
        { _id: false }
      ),
      default: null,
    },
    print_receipt_after_payment: { type: Boolean, default: false },
    kitchen_stations: { type: [String], enum: POS_STATIONS, default: () => [...POS_STATIONS] },
  },
  { _id: false }
);

const venueRegisterSchema = new Schema<IVenueRegister>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    name: { type: String, required: true, trim: true, maxlength: POS_LIMITS.registerName },
    location: { type: String, default: '', trim: true, maxlength: POS_LIMITS.registerLocation },
    device_id: { type: Schema.Types.ObjectId, ref: 'VenueDevice', default: null },
    settings: { type: settingsSchema, default: () => ({}) },
    active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_registers' }
);

// A venue's registers, by name.
venueRegisterSchema.index({ venue_id: 1, active: -1, name: 1 });
// One register per device: the database, not a read-then-write, refuses a second.
venueRegisterSchema.index({ device_id: 1 }, { unique: true, partialFilterExpression: { device_id: { $type: 'objectId' } } });

export const VenueRegisterModel = model<IVenueRegister>('VenueRegister', venueRegisterSchema);
