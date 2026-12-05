import { Schema, model, type Document, Types } from 'mongoose';

/**
 * One install of the Duncit member app that Duncit itself has seen open — the
 * first time a device id (the install's DUID, kept in the Keychain / secure
 * storage) reported an iOS or Android app session.
 *
 * This is NOT a store download. It is what Duncit observes: it needs the app
 * to be opened, and the member to allow analytics (events are sent only with
 * consent); a reinstall that loses secure storage counts again, and a
 * download never opened never counts. The App Downloads page keeps it in its
 * own row, beside the stores' official numbers, and never adds the two.
 */

export const OBSERVED_PLATFORMS = ['ios', 'android'] as const;
export type ObservedPlatform = (typeof OBSERVED_PLATFORMS)[number];

export interface IAppInstall extends Document {
  device_id: string;
  platform: ObservedPlatform;
  /** The earliest session start seen for the device: its first open as far as Duncit knows. */
  first_seen_at: Date;
  first_app_version: string;
  device_type: string;
  /** The first member who signed in on the install; null while only a visitor used it. */
  user_id: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const appInstallSchema = new Schema<IAppInstall>(
  {
    device_id: { type: String, required: true, trim: true, unique: true },
    platform: { type: String, enum: OBSERVED_PLATFORMS, required: true },
    first_seen_at: { type: Date, required: true },
    first_app_version: { type: String, default: '', trim: true },
    device_type: { type: String, default: '', trim: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'app_installs', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

appInstallSchema.index({ first_seen_at: -1, platform: 1 });

export const AppInstallModel = model<IAppInstall>('AppInstall', appInstallSchema);
