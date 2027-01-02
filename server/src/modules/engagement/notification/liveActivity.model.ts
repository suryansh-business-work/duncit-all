import { Schema, model, type Document, Types } from 'mongoose';
import { APP_BUILD_APPS, type AppBuildApp } from '@modules/platform/appBuild/appBuild.model';

/**
 * One countdown card on one iPhone (an iOS Live Activity), from the push that
 * started it until it is taken down.
 */
export interface ILiveActivity extends Document {
  user_id: Types.ObjectId;
  /** The phone: its own APNs token. One card per phone and key. */
  device_token: string;
  app?: AppBuildApp | null;
  key: string;
  /** Sent inside the card; the phone shows it to report the card's own token. */
  ticket: string;
  /** The card's own APNs token, once the phone has reported it. */
  token?: string | null;
  title: string;
  body: string;
  until: Date;
  urgent_at?: Date | null;
  /** Taken down: a token that arrives after this is ended at once. */
  closed: boolean;
  started_at: Date;
}

const DAY_SECONDS = 86_400;

const liveActivitySchema = new Schema<ILiveActivity>({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  device_token: { type: String, required: true },
  app: { type: String, enum: [...APP_BUILD_APPS, null], default: null },
  key: { type: String, required: true },
  ticket: { type: String, required: true, unique: true },
  token: { type: String, default: null },
  title: { type: String, required: true },
  body: { type: String, required: true },
  until: { type: Date, required: true, index: true },
  urgent_at: { type: Date, default: null },
  closed: { type: Boolean, default: false },
  // iOS has ended and removed a card long before a day is out.
  started_at: { type: Date, required: true, expires: DAY_SECONDS },
});

liveActivitySchema.index({ device_token: 1, key: 1 }, { unique: true });
liveActivitySchema.index({ key: 1, user_id: 1 });

export const LiveActivityModel = model<ILiveActivity>('LiveActivity', liveActivitySchema);
