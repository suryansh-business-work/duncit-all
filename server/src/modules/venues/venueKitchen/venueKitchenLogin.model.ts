import { Schema, model, type Document, type Types } from 'mongoose';
import { VENUE_KITCHEN_ROLES, type VenueKitchenRole } from './venueKitchen.constants';

/**
 * One staff screen login of a venue — at most one per role. The owner sets the
 * e-mail and the password in Venue Studio; whoever holds them signs the role's
 * screen in (a kitchen TV, a manager's tablet).
 *
 * `session_version` is what ends every screen of the role at once: each
 * session carries the version it was opened at, and a new password (or a
 * removed login, which deletes the row) leaves no session matching.
 */
export interface IVenueKitchenLogin extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  role: VenueKitchenRole;
  /** Lower case, trimmed. */
  email: string;
  /** bcrypt. Never selected unless asked for. */
  password_hash: string;
  session_version: number;
  last_sign_in_at: Date | null;
  created_by: Types.ObjectId | null;
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const venueKitchenLoginSchema = new Schema<IVenueKitchenLogin>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    role: { type: String, enum: VENUE_KITCHEN_ROLES, required: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    password_hash: { type: String, required: true, select: false },
    session_version: { type: Number, default: 1, min: 1 },
    last_sign_in_at: { type: Date, default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_kitchen_logins' }
);

// One login per role per venue — the database, not a read-then-write, refuses a second.
venueKitchenLoginSchema.index({ venue_id: 1, role: 1 }, { unique: true, name: 'venue_kitchen_login_role' });

export const VenueKitchenLoginModel = model<IVenueKitchenLogin>('VenueKitchenLogin', venueKitchenLoginSchema);
