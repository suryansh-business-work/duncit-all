import { Schema, model, type Document, Types } from 'mongoose';
import { APP_BUILD_APPS, type AppBuildApp, type AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';

/**
 * Which version of one app one device runs, as far as Duncit has seen: Tech ›
 * Mobile Applications › Installed versions counts these.
 *
 * Written from the request headers of signed-in store builds (installTracker),
 * one row per app, platform and device: the device id (`x-duid`, kept in the
 * secure store, so it survives an update) or, for a build that sends none, the
 * account. An update moves the row to the new version; a device nobody signs in
 * on is never seen, and a deleted app simply stops being seen, which is why the
 * page counts only rows seen within a window.
 *
 * `version` is empty for a build from before the version header: it is known to
 * run the app, not which version of it.
 */
export interface IAppInstallVersion extends Document {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  /** `duid:<device id>` or `user:<account id>`. */
  device_key: string;
  user_id: Types.ObjectId;
  version: string;
  first_seen_at: Date;
  last_seen_at: Date;
}

const appInstallVersionSchema = new Schema<IAppInstallVersion>(
  {
    app: { type: String, enum: APP_BUILD_APPS, required: true },
    platform: { type: String, enum: ['ANDROID', 'IOS'], required: true },
    device_key: { type: String, required: true, trim: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: String, default: '', trim: true },
    first_seen_at: { type: Date, required: true },
    last_seen_at: { type: Date, required: true },
  },
  { collection: 'app_install_versions' }
);

// One row per device of each app; the page reads one app and platform within a window.
appInstallVersionSchema.index({ app: 1, platform: 1, device_key: 1 }, { unique: true });
appInstallVersionSchema.index({ app: 1, platform: 1, last_seen_at: -1 });

export const AppInstallVersionModel = model<IAppInstallVersion>('AppInstallVersion', appInstallVersionSchema);
