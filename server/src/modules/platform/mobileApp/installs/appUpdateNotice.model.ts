import { Schema, model, type Document, Types } from 'mongoose';
import { APP_BUILD_APPS, type AppBuildApp, type AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';

/**
 * One "please update" notice sent from Tech › Installed versions to everybody
 * on an older version of one app and platform. Kept so the same press is never
 * sent twice (the idempotency key) and nobody is told twice in a day about the
 * same live version (the cooldown), and so the audit can say who sent what.
 */
export interface IAppUpdateNotice extends Document {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  idempotency_key: string;
  live_version: string;
  title: string;
  body: string;
  link_url: string;
  notification_id: Types.ObjectId | null;
  /** SENDING until every push has been tried. */
  status: 'SENDING' | 'SENT' | 'FAILED';
  users: number;
  delivered: number;
  failed: number;
  error: string;
  sent_by: string;
  created_at: Date;
  updated_at: Date;
}

const appUpdateNoticeSchema = new Schema<IAppUpdateNotice>(
  {
    app: { type: String, enum: APP_BUILD_APPS, required: true },
    platform: { type: String, enum: ['ANDROID', 'IOS'], required: true },
    idempotency_key: { type: String, required: true, trim: true },
    live_version: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    link_url: { type: String, default: '' },
    notification_id: { type: Schema.Types.ObjectId, ref: 'Notification', default: null },
    status: { type: String, enum: ['SENDING', 'SENT', 'FAILED'], default: 'SENDING' },
    users: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    error: { type: String, default: '' },
    sent_by: { type: String, required: true },
  },
  { collection: 'app_update_notices', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

appUpdateNoticeSchema.index({ idempotency_key: 1 }, { unique: true });
appUpdateNoticeSchema.index({ app: 1, platform: 1, created_at: -1 });

export const AppUpdateNoticeModel = model<IAppUpdateNotice>('AppUpdateNotice', appUpdateNoticeSchema);
