import { Schema, model, type Document } from 'mongoose';
import { APP_BUILD_APPS, type AppBuildApp } from './appBuild.model';

/**
 * The App Store profile of one app's countdown widget (the iOS Live Activity
 * extension). Kept apart from IosSigning: it is not an identity, and must never
 * be read as the app's newest one.
 */
export interface IIosWidgetSigning extends Document {
  app: AppBuildApp;
  /** The widget's own App ID: the app's bundle ID plus `.countdown`. */
  bundle_id: string;
  /** The member identity's certificate it was made on. */
  certificate_id: string;
  profile_uuid: string;
  profile_name: string;
  /** The .mobileprovision file, base64. */
  profile_base64: string;
  created_by: string;
  created_at: Date;
}

const iosWidgetSigningSchema = new Schema<IIosWidgetSigning>(
  {
    app: { type: String, enum: APP_BUILD_APPS, required: true },
    bundle_id: { type: String, required: true },
    certificate_id: { type: String, required: true },
    profile_uuid: { type: String, required: true },
    profile_name: { type: String, default: '' },
    profile_base64: { type: String, required: true },
    created_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

iosWidgetSigningSchema.index({ bundle_id: 1, certificate_id: 1, created_at: -1 });

export const IosWidgetSigningModel = model<IIosWidgetSigning>('IosWidgetSigning', iosWidgetSigningSchema);
