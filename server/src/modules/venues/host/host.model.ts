import { Schema, model, Types, type Document } from 'mongoose';
import {
  bankAccountSchema,
  blankBankAccount,
  type IBankAccountVerification,
} from '@modules/finance/finance/bankAccount';
import { nextEntityNo } from '@modules/venues/entityIdCounter';
import { attachEntityAudit } from '@modules/platform/entityAudit/entityAudit.attach';
import { idDocumentSchema, type IIdDocument } from '@modules/access/verification/idDocument';
import { bannerKitSchema, blankBannerKit, type IBannerKit } from '@modules/venues/bannerKit/bannerKit.model';

export type HostStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface IHostCategory {
  super_category_id: Types.ObjectId | null;
  category_id: Types.ObjectId | null;
  sub_category_id: Types.ObjectId | null;
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
  request_no: string;
}

export interface IHost extends Document {
  /** Permanent human id (HOST-000001) shown in the Onboarded Hosts table. */
  host_no: string | null;
  user_id: Types.ObjectId;
  // Step 1: Personal
  full_name: string;
  email: string;
  phone: string;
  dob: Date | null;
  // Step 2: Identity
  aadhar_number: string;
  pan_number: string;
  aadhar_image_url: string;
  pan_image_url: string;
  /** Which documents onboarding collects from this host; on unless an admin switched one off. */
  aadhar_required: boolean;
  pan_required: boolean;
  police_verification_required: boolean;
  /** Driving licence, Voter ID, Passport, Electricity bill: each one listed is switched on. */
  id_documents: IIdDocument[];
  passport_photo_url: string;
  // Step 3: Verification
  police_verification_url: string;
  full_address: string;
  bank_account: IBankAccountVerification;
  tags: string[];
  // Categories this host is approved to operate in. Seeded from approved Host
  // Requests (one entry per HOSTREQ) and backfilled from historical HostLeads.
  host_categories: IHostCategory[];
  /** What the host's pod banners are made from. Absent on a host saved before kits existed. */
  banner_kit?: IBannerKit;
  // Step 4: Confirmation handled by submit
  step_completed: number;
  status: HostStatus;
  is_active: boolean;
  /** Admin-set cap on monthly Pod Requests to venues; null = the default of 10. */
  venue_requests_limit_override: number | null;
  /** Admin-set Minimum Advance Days for this host's new pods (1-30); null = the platform's Pod Settings value. */
  pod_min_advance_days_override: number | null;
  reviewer_notes: string;
  submitted_at: Date | null;
  approved_at: Date | null;
  rejected_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const hostCategorySchema = new Schema<IHostCategory>(
  {
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    sub_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    super_category_name: { type: String, default: '' },
    category_name: { type: String, default: '' },
    sub_category_name: { type: String, default: '' },
    request_no: { type: String, default: '' },
  },
  { _id: false }
);

const hostSchema = new Schema<IHost>(
  {
    host_no: { type: String, default: null, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    full_name: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    dob: { type: Date, default: null },
    aadhar_number: { type: String, default: '' },
    pan_number: { type: String, default: '' },
    aadhar_image_url: { type: String, default: '' },
    pan_image_url: { type: String, default: '' },
    aadhar_required: { type: Boolean, default: true },
    pan_required: { type: Boolean, default: true },
    police_verification_required: { type: Boolean, default: true },
    id_documents: { type: [idDocumentSchema], default: [] },
    passport_photo_url: { type: String, default: '' },
    police_verification_url: { type: String, default: '' },
    full_address: { type: String, default: '' },
    bank_account: { type: bankAccountSchema, default: blankBankAccount },
    tags: { type: [String], default: [] },
    host_categories: { type: [hostCategorySchema], default: [] },
    banner_kit: { type: bannerKitSchema, default: blankBannerKit },
    step_completed: { type: Number, default: 0, min: 0, max: 4 },
    status: { type: String, enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'], default: 'DRAFT' },
    is_active: { type: Boolean, default: true },
    venue_requests_limit_override: { type: Number, default: null, min: 0 },
    pod_min_advance_days_override: { type: Number, default: null, min: 1, max: 30 },
    reviewer_notes: { type: String, default: '' },
    submitted_at: { type: Date, default: null },
    approved_at: { type: Date, default: null },
    rejected_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Assign a permanent human id on creation (unique, sequential) — surfaced in the
// Onboarded Hosts table for tracking / search / reporting.
hostSchema.pre('save', async function assignHostNo(this: IHost) {
  if (this.isNew && !this.host_no) this.host_no = await nextEntityNo('HOST', 'host');
});

// Every write through mongoose is diffed and appended to the entity change
// log (rule: the trail is captured at the model, never per service).
attachEntityAudit(hostSchema, 'HOST');

export const HostModel = model<IHost>('Host', hostSchema);
