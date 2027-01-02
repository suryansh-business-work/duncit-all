/**
 * One row per booking request whose notification is on the venue owner's phone:
 * what the hourly reminders are counted from, and what says a countdown is still
 * to be taken down once the request is answered. Kept beside the slot rather
 * than on it, because a refused or expired hold is deleted.
 */
import { Schema, model, type Document, type Types } from 'mongoose';

export interface IVenueRequestPush extends Document {
  slot_id: Types.ObjectId;
  owner_user_id: Types.ObjectId;
  pod_id: Types.ObjectId;
  pod_title: string;
  /** Where tapping the notification lands. */
  link_url: string | null;
  /** The offer round it was sent for; 0 for a request with no offer. */
  round: number;
  /** When that round reached the venue: reminder n is due n intervals later. */
  started_at: Date;
  /** The last reminder claimed, so a restart or a second server never sends it again. */
  reminders: number;
}

const venueRequestPushSchema = new Schema<IVenueRequestPush>({
  slot_id: { type: Schema.Types.ObjectId, ref: 'VenueSlot', required: true, unique: true },
  owner_user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true },
  pod_title: { type: String, default: '' },
  link_url: { type: String, default: null },
  round: { type: Number, default: 0 },
  started_at: { type: Date, required: true },
  reminders: { type: Number, default: 0 },
});

export const VenueRequestPushModel = model<IVenueRequestPush>('VenueRequestPush', venueRequestPushSchema);
