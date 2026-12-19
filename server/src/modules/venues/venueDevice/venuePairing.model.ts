import { Schema, model, type Document, type Types } from 'mongoose';
import type { PairedCamera } from '@modules/venues/venueCamera/venueCamera.paired';
import { DEVICE_NAME_MAX, VENUE_DEVICE_ROLES, type VenueDeviceRole } from './venueDevice.constants';

/**
 * A six-digit code an owner (or a manager device) shows so a second phone can
 * join the venue. Only an HMAC of the code is stored: the code itself exists on
 * the screen that shows it and nowhere else.
 */
export const PAIRING_STATUSES = ['ACTIVE', 'USED', 'DECLINED', 'REPLACED', 'EXPIRED'] as const;
export type PairingStatus = (typeof PAIRING_STATUSES)[number];

export interface IVenuePairingCode extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  code_hash: string;
  role: VenueDeviceRole;
  device_name: string;
  /** The camera this phone will be, added the moment it joins; null when only a device is paired. */
  camera: PairedCamera | null;
  status: PairingStatus;
  expires_at: Date;
  used_at: Date | null;
  /** Previews, accepts and declines this code has answered. */
  attempts: number;
  created_by_kind: 'OWNER' | 'DEVICE';
  /** The user id or device id that made it — a new code from the same maker replaces this one. */
  created_by_id: string;
  created_by_label: string;
  created_by_user_id: Types.ObjectId | null;
  created_at: Date;
}

const pairingSchema = new Schema<IVenuePairingCode>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    code_hash: { type: String, required: true },
    role: { type: String, enum: VENUE_DEVICE_ROLES, required: true },
    device_name: { type: String, required: true, trim: true, maxlength: DEVICE_NAME_MAX },
    camera: { type: new Schema({ name: String, area: String, purpose: String }, { _id: false }), default: null },
    status: { type: String, enum: PAIRING_STATUSES, default: 'ACTIVE' },
    expires_at: { type: Date, required: true },
    used_at: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    created_by_kind: { type: String, enum: ['OWNER', 'DEVICE'], required: true },
    created_by_id: { type: String, required: true },
    created_by_label: { type: String, default: '' },
    created_by_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'venue_pairing_codes' }
);

// Two live codes can never share a hash: a clash is caught at insert and a new code drawn.
pairingSchema.index(
  { code_hash: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' }, name: 'venue_pairing_active_code' }
);
// "A new code replaces my previous one."
pairingSchema.index({ venue_id: 1, created_by_id: 1, status: 1 }, { name: 'venue_pairing_maker' });
// Sweeping stale live codes before a new one is drawn.
pairingSchema.index({ status: 1, expires_at: 1 }, { name: 'venue_pairing_stale' });
// A code is useless five minutes after it is made; its row goes a day later.
pairingSchema.index({ expires_at: 1 }, { expireAfterSeconds: 24 * 60 * 60, name: 'venue_pairing_ttl' });

export const VenuePairingCodeModel = model<IVenuePairingCode>('VenuePairingCode', pairingSchema);

/**
 * Wrong codes counted per caller (a hash of the IP, and the device id when the
 * app sends one), so nobody can walk the million codes from one place.
 */
export interface IVenuePairingThrottle extends Document<Types.ObjectId> {
  key: string;
  failures: number;
  window_ends_at: Date;
}

const throttleSchema = new Schema<IVenuePairingThrottle>(
  {
    key: { type: String, required: true },
    failures: { type: Number, default: 0 },
    window_ends_at: { type: Date, required: true },
  },
  { collection: 'venue_pairing_throttles', versionKey: false }
);

throttleSchema.index({ key: 1 }, { unique: true, name: 'venue_pairing_throttle_key' });
throttleSchema.index({ window_ends_at: 1 }, { expireAfterSeconds: 0, name: 'venue_pairing_throttle_ttl' });

export const VenuePairingThrottleModel = model<IVenuePairingThrottle>('VenuePairingThrottle', throttleSchema);
