import mongoose, { Schema, type Types } from 'mongoose';
import { EMAIL_LOG_SOURCES, type EmailLogSource } from '@modules/content/emailLog/emailLog.model';

/**
 * Whether one account wants offers and news pushed to its devices. Booking
 * updates, messages and every other service alert never read this.
 *
 * Only a stated choice is stored. No document reads as on, which is what every
 * account had before the question existed.
 */
export interface IPushPreference {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  promotional: boolean;
  created_at: Date;
  updated_at: Date;
}

const pushPreferenceSchema = new Schema<IPushPreference>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    promotional: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const PushPreferenceModel =
  (mongoose.models.PushPreference as mongoose.Model<IPushPreference>) ||
  mongoose.model<IPushPreference>('PushPreference', pushPreferenceSchema);

/** One answer, kept forever: what they chose, from where, and the words they read. */
export interface IPushPreferenceEvent {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  enabled: boolean;
  source: EmailLogSource;
  source_detail: string;
  wording: string;
  wording_version: string;
  created_at: Date;
}

const pushPreferenceEventSchema = new Schema<IPushPreferenceEvent>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    enabled: { type: Boolean, required: true },
    source: { type: String, enum: EMAIL_LOG_SOURCES, default: 'SERVER' },
    source_detail: { type: String, default: '' },
    wording: { type: String, default: '' },
    wording_version: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

pushPreferenceEventSchema.index({ user_id: 1, created_at: -1 });

export const PushPreferenceEventModel =
  (mongoose.models.PushPreferenceEvent as mongoose.Model<IPushPreferenceEvent>) ||
  mongoose.model<IPushPreferenceEvent>('PushPreferenceEvent', pushPreferenceEventSchema);
