import { Schema, model, InferSchemaType } from 'mongoose';
import { BANK_PAYOUT_METHODS } from '@modules/finance/finance/bankAccount';

/**
 * The verification kinds a user can submit (B22).
 *
 * AADHAAR, PAN and BANK_ACCOUNT came later, then PHONE and WHATSAPP (the
 * account's own numbers, proved by a code over SMS and WhatsApp).
 * LEGACY_VERIFICATION_TYPES is the list app versions released before them know
 * how to draw, and what `myVerifications` returns when a caller does not name
 * the types it wants.
 */
export const VERIFICATION_TYPES = ['IDENTITY', 'ADDRESS', 'EMAIL', 'PHONE', 'WHATSAPP', 'AADHAAR', 'PAN', 'BANK_ACCOUNT'] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];
export const LEGACY_VERIFICATION_TYPES: readonly VerificationType[] = ['IDENTITY', 'ADDRESS', 'EMAIL'];

// VERIFIED_BY_APP is a derived, terminal status (e.g. EMAIL verified at login).
// It is never stored — only PENDING / APPROVED / REJECTED reach the DB.
export const VERIFICATION_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'VERIFIED_BY_APP',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/**
 * Where the ₹1 bank check stands:
 *  - IN_PROGRESS — Razorpay has the request and has not answered yet;
 *  - MATCHED — the bank confirmed the account and its name matched (approved);
 *  - MISMATCH — the bank confirmed the account under another name (admin decides);
 *  - FAILED — the bank or Razorpay could not confirm the account (rejected).
 */
export const BANK_CHECK_STATES = ['IN_PROGRESS', 'MATCHED', 'MISMATCH', 'FAILED'] as const;
export type BankCheckState = (typeof BANK_CHECK_STATES)[number];

const addressSchema = new Schema(
  {
    line1: { type: String, required: true, trim: true },
    line2: { type: String, default: null, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    country: { type: String, default: null, trim: true },
  },
  { _id: false }
);

/** The account a BANK_ACCOUNT verification is about. */
const verificationBankSchema = new Schema(
  {
    payout_method: { type: String, enum: BANK_PAYOUT_METHODS, required: true },
    account_holder_name: { type: String, default: '', trim: true },
    account_number: { type: String, default: '' },
    ifsc_code: { type: String, default: '' },
    upi_id: { type: String, default: '' },
  },
  { _id: false }
);

/** What the ₹1 check found. The attempt log (BankCheckAttempt) keeps every try. */
const bankCheckSchema = new Schema(
  {
    state: { type: String, enum: BANK_CHECK_STATES, required: true },
    attempt_id: { type: Schema.Types.ObjectId, ref: 'BankCheckAttempt', default: null },
    razorpay_validation_id: { type: String, default: '' },
    registered_name: { type: String, default: '' },
    failure_reason: { type: String, default: '', maxlength: 500 },
    checked_at: { type: Date, default: null },
  },
  { _id: false }
);

/**
 * Where an outside vendor's PAN or Aadhaar check stands (Onboarding > Verification):
 *  - IN_PROGRESS — the vendor has the request;
 *  - MATCHED — the record exists and its name matches the profile (approved);
 *  - MISMATCH — the record exists under another name (an admin decides);
 *  - INVALID — the vendor found no such PAN (rejected);
 *  - ERROR — the vendor could not answer (an admin reviews by hand).
 */
export const VENDOR_CHECK_STATES = ['IN_PROGRESS', 'MATCHED', 'MISMATCH', 'INVALID', 'ERROR'] as const;
export type VendorCheckState = (typeof VENDOR_CHECK_STATES)[number];

/** What the vendor said. The trail (VerificationLog) keeps every call. */
const vendorCheckSchema = new Schema(
  {
    vendor: { type: String, enum: ['SANDBOX', 'CASHFREE', 'SUREPASS'], required: true },
    state: { type: String, enum: VENDOR_CHECK_STATES, required: true },
    registered_name: { type: String, default: '' },
    failure_reason: { type: String, default: '', maxlength: 500 },
    test_mode: { type: Boolean, default: false },
    checked_at: { type: Date, default: null },
  },
  { _id: false }
);

// One row per (user, type). The "NOT_SUBMITTED" state is implicit (no row), so
// the stored statuses are only PENDING / APPROVED / REJECTED.
const userVerificationSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: VERIFICATION_TYPES, required: true },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    // IDENTITY, AADHAAR and PAN use a document upload; ADDRESS the embedded address.
    document_url: { type: String, default: null },
    address: { type: addressSchema, default: null },
    // Never the full Aadhaar number: UIDAI allows only the last four to be kept.
    aadhaar_last4: { type: String, default: null },
    pan_number: { type: String, default: null },
    bank: { type: verificationBankSchema, default: null },
    bank_check: { type: bankCheckSchema, default: null },
    vendor_check: { type: vendorCheckSchema, default: null },
    reject_reason: { type: String, default: null },
    reviewed_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

userVerificationSchema.index({ user_id: 1, type: 1 }, { unique: true });
// The webhook and the status refresh find a bank check by Razorpay's id.
userVerificationSchema.index({ 'bank_check.razorpay_validation_id': 1 }, { sparse: true });

export type UserVerificationDoc = InferSchemaType<typeof userVerificationSchema> & { _id: any };
export const UserVerificationModel = model('UserVerification', userVerificationSchema);
