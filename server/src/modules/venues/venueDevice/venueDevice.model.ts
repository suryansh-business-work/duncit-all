import { Schema, model, type Document, type Types } from 'mongoose';
import {
  DEVICE_MODEL_MAX,
  DEVICE_NAME_MAX,
  VENUE_DEVICE_PLATFORMS,
  VENUE_DEVICE_ROLES,
  type VenueDevicePlatform,
  type VenueDeviceRole,
} from './venueDevice.constants';

/**
 * One phone or tablet paired with a venue. Its session carries the
 * `session_version` it was opened at: revoking bumps the version, so the device
 * is signed out on its very next call. A revoked device is kept for the record.
 */
export interface IVenueDevice extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  name: string;
  role: VenueDeviceRole;
  platform: VenueDevicePlatform;
  /** The phone or tablet model, e.g. Pixel 8. (Not `model`: that name is Mongoose's.) */
  device_model: string;
  session_version: number;
  last_seen_at: Date | null;
  revoked_at: Date | null;
  /** Who handed out the code: "Owner", "Duncit staff" or the pairing device's name. */
  paired_by: string;
  paired_by_user_id: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const venueDeviceSchema = new Schema<IVenueDevice>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    name: { type: String, required: true, trim: true, maxlength: DEVICE_NAME_MAX },
    role: { type: String, enum: VENUE_DEVICE_ROLES, required: true },
    platform: { type: String, enum: VENUE_DEVICE_PLATFORMS, default: 'OTHER' },
    device_model: { type: String, default: '', trim: true, maxlength: DEVICE_MODEL_MAX },
    session_version: { type: Number, default: 1, min: 1 },
    last_seen_at: { type: Date, default: null },
    revoked_at: { type: Date, default: null },
    paired_by: { type: String, default: '' },
    paired_by_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'venue_devices' }
);

// The device list: a venue's devices still paired, oldest first.
venueDeviceSchema.index({ venue_id: 1, revoked_at: 1, created_at: 1 }, { name: 'venue_devices_list' });

export const VenueDeviceModel = model<IVenueDevice>('VenueDevice', venueDeviceSchema);
