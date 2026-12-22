import { Schema, model, type Document } from 'mongoose';
import { APP_BUILD_APPS, type AppBuildApp, type AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';

/**
 * What this server knows about one app on one store that no build row carries:
 * which organizations may get it, what a person has confirmed about the store's
 * own settings, and what the last checks answered.
 */

/** How far a person has got with one setting that lives in a store's console. */
export const MOBILE_SETUP_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'CONFIRMED'] as const;
export type MobileSetupStatus = (typeof MOBILE_SETUP_STATUSES)[number];

/** Whether the store's public listing answers for the app. UNKNOWN when the check could not be made. */
export type MobilePublicVisibility = 'YES' | 'NO' | 'UNKNOWN';

export interface IMobileOrganization {
  organization_id: string;
  name: string;
  description: string;
}

export interface IMobilePublicCheck {
  visible: MobilePublicVisibility;
  detail: string;
  checked_at: Date | null;
}

export interface IMobileConnectionCheck {
  ok: boolean;
  message: string;
  by: string;
  checked_at: Date | null;
}

/** The Advertising ID answer on Google Play's App content page. Play has no API to read it, so a person records it. */
/** Where the app is sold: India only (the default), or everywhere the store allows. */
export const MOBILE_AVAILABILITIES = ['INDIA', 'GLOBAL'] as const;
export type MobileAvailability = (typeof MOBILE_AVAILABILITIES)[number];

export const AD_ID_ANSWERS = ['UNSET', 'USES', 'NONE'] as const;
export type AdIdAnswer = (typeof AD_ID_ANSWERS)[number];

/**
 * What a person confirmed on Google Play's App content page. Play's API reads
 * none of these three, and they are legal answers, so nothing here is ever
 * filled in by the server or by an assistant: a person records it.
 */
export interface IMobileDeclarations {
  content_rating_at: Date | null;
  data_safety_at: Date | null;
  ad_id: AdIdAnswer;
  recorded_by: string;
}

export interface IMobileAppState extends Document {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  organizations: IMobileOrganization[];
  /** Android Enterprise enrollment, or the Apple Business account's verification. */
  enrollment_status: MobileSetupStatus;
  /** Managed Google Play restriction, or Apple's Private distribution method. */
  distribution_status: MobileSetupStatus;
  /** Managed testing on Google, device management (MDM) on Apple. */
  management_status: MobileSetupStatus;
  /**
   * When a person last confirmed, in the store's console, that the app reaches
   * these organizations only. Neither store's API reports that setting, so this
   * is always a person's word — it is cleared whenever the organizations change.
   */
  confirmed_at: Date | null;
  confirmed_by: string;
  confirmation_note: string;
  public_check: IMobilePublicCheck;
  connection: IMobileConnectionCheck;
  declarations: IMobileDeclarations;
  /** Applied to App Store Connect on release; Google Play's countries are only checked, since its API cannot change them. */
  availability: MobileAvailability;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true };
const setupStatus = { type: String, enum: MOBILE_SETUP_STATUSES, default: 'NOT_STARTED' as const };

const organizationSchema = new Schema<IMobileOrganization>(
  { organization_id: { type: String, required: true, trim: true }, name: text, description: text },
  { _id: false }
);

const publicCheckSchema = new Schema<IMobilePublicCheck>(
  {
    visible: { type: String, enum: ['YES', 'NO', 'UNKNOWN'], default: 'UNKNOWN' },
    detail: { type: String, default: '' },
    checked_at: { type: Date, default: null },
  },
  { _id: false }
);

const connectionSchema = new Schema<IMobileConnectionCheck>(
  {
    ok: { type: Boolean, default: false },
    message: { type: String, default: '' },
    by: text,
    checked_at: { type: Date, default: null },
  },
  { _id: false }
);

const declarationsSchema = new Schema<IMobileDeclarations>(
  {
    content_rating_at: { type: Date, default: null },
    data_safety_at: { type: Date, default: null },
    ad_id: { type: String, enum: AD_ID_ANSWERS, default: 'UNSET' },
    recorded_by: text,
  },
  { _id: false }
);

const mobileAppStateSchema = new Schema<IMobileAppState>(
  {
    app: { type: String, enum: APP_BUILD_APPS, required: true },
    platform: { type: String, enum: ['ANDROID', 'IOS'], required: true },
    organizations: { type: [organizationSchema], default: [] },
    enrollment_status: setupStatus,
    distribution_status: setupStatus,
    management_status: setupStatus,
    confirmed_at: { type: Date, default: null },
    confirmed_by: text,
    confirmation_note: { type: String, default: '' },
    public_check: { type: publicCheckSchema, default: () => ({}) },
    connection: { type: connectionSchema, default: () => ({}) },
    declarations: { type: declarationsSchema, default: () => ({}) },
    availability: { type: String, enum: MOBILE_AVAILABILITIES, default: 'INDIA' },
    updated_by: text,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

mobileAppStateSchema.index({ app: 1, platform: 1 }, { unique: true });

export const MobileAppStateModel = model<IMobileAppState>('MobileAppState', mobileAppStateSchema);

/**
 * One production release at a time per app and platform. The unique key is the
 * guard: two presses — on two builds, from two people, on two servers — cannot
 * both insert it. `expires_at` frees a lock whose server died.
 */
export interface IMobileReleaseLock extends Document {
  key: string;
  owner: string;
  expires_at: Date;
}

const mobileReleaseLockSchema = new Schema<IMobileReleaseLock>({
  key: { type: String, required: true, unique: true },
  owner: { type: String, required: true },
  expires_at: { type: Date, required: true },
});

export const MobileReleaseLockModel = model<IMobileReleaseLock>('MobileReleaseLock', mobileReleaseLockSchema);

/** Everything a person or the server did to one app's releases and settings. Append-only. */
export interface IMobileAppAudit extends Document {
  app: AppBuildApp;
  platform: AppBuildPlatform | null;
  action: string;
  summary: string;
  actor: string;
  created_at: Date;
}

const mobileAppAuditSchema = new Schema<IMobileAppAudit>(
  {
    app: { type: String, enum: APP_BUILD_APPS, required: true },
    platform: { type: String, enum: ['ANDROID', 'IOS', null], default: null },
    action: { type: String, required: true },
    summary: { type: String, default: '' },
    actor: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

// The Audit Logs table reads one app's entries newest first.
mobileAppAuditSchema.index({ app: 1, created_at: -1 });

export const MobileAppAuditModel = model<IMobileAppAudit>('MobileAppAudit', mobileAppAuditSchema);
