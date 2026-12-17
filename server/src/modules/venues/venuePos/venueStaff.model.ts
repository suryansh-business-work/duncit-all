import { Schema, model, type Document, type Types } from 'mongoose';
import { POS_LIMITS, POS_STAFF_ROLES, type PosStaffRole } from './venuePos.constants';

/**
 * A person who works the venue's counter or kitchen. They have no Duncit
 * account: a manager approves a discount, a void or a refund by typing their
 * own 4–6 digit PIN on the register, checked here against a bcrypt hash. A
 * run of wrong PINs locks that person's PIN for a while.
 */
export interface IVenueStaff extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  name: string;
  role: PosStaffRole;
  /** bcrypt. Never selected by default and never sent anywhere. Empty until the PIN is set. */
  pin_hash: string;
  pin_set_at: Date | null;
  failed_pin_attempts: number;
  pin_locked_until: Date | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const venueStaffSchema = new Schema<IVenueStaff>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    name: { type: String, required: true, trim: true, maxlength: POS_LIMITS.staffName },
    role: { type: String, enum: POS_STAFF_ROLES, required: true },
    pin_hash: { type: String, default: '', select: false },
    pin_set_at: { type: Date, default: null },
    failed_pin_attempts: { type: Number, default: 0, min: 0 },
    pin_locked_until: { type: Date, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_staff' }
);

// The staff list and the manager picker: a venue's people, active first, by name.
venueStaffSchema.index({ venue_id: 1, active: -1, name: 1 });

export const VenueStaffModel = model<IVenueStaff>('VenueStaff', venueStaffSchema);
