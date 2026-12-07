import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One line of the verification trail (Onboarding > Verification > Logs): every
 * call to a KYC vendor, every ₹1 bank check started, every phone or WhatsApp code sent
 * and checked, every admin verdict and
 * every change to the verification settings.
 *
 * It never holds a full Aadhaar number, a full account number or a vendor key:
 * `detail_last4` is all of a number that is kept. `reference_id` is the
 * vendor's handle for a pending Aadhaar OTP — needed for the verify step, never
 * returned by the API.
 */

export const VERIFICATION_LOG_VENDORS = ['SANDBOX', 'CASHFREE', 'SUREPASS', 'RAZORPAY', 'MANUAL', 'MSG91', 'AISENSY'] as const;
export const VERIFICATION_LOG_ACTIONS = [
  'PAN_CHECK',
  'AADHAAR_OTP',
  'AADHAAR_VERIFY',
  'BANK_CHECK',
  'REVIEW',
  'SETTINGS',
  'PHONE_OTP',
  'PHONE_VERIFY',
  'WHATSAPP_OTP',
  'WHATSAPP_VERIFY',
] as const;
/** The documents a trail line can be about; null for a settings change. */
export const VERIFICATION_LOG_TYPES = ['AADHAAR', 'PAN', 'BANK_ACCOUNT', 'PHONE', 'WHATSAPP'] as const;
export type VerificationLogType = (typeof VERIFICATION_LOG_TYPES)[number];
export const VERIFICATION_LOG_OUTCOMES = [
  'SENT',
  'MATCHED',
  'MISMATCH',
  'INVALID',
  'WRONG_OTP',
  'ERROR',
  'IN_PROGRESS',
  'FAILED',
  'APPROVED',
  'REJECTED',
  'CHANGED',
] as const;

export type VerificationLogVendor = (typeof VERIFICATION_LOG_VENDORS)[number];
export type VerificationLogAction = (typeof VERIFICATION_LOG_ACTIONS)[number];
export type VerificationLogOutcome = (typeof VERIFICATION_LOG_OUTCOMES)[number];

/** Actions that cost a vendor call — what the daily vendor cap counts. */
export const VENDOR_BILLED_ACTIONS: readonly VerificationLogAction[] = ['PAN_CHECK', 'AADHAAR_OTP'];

const verificationLogSchema = new Schema(
  {
    // Null for a settings change, which is about no one person.
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: [...VERIFICATION_LOG_TYPES, null], default: null },
    vendor: { type: String, enum: VERIFICATION_LOG_VENDORS, required: true },
    action: { type: String, enum: VERIFICATION_LOG_ACTIONS, required: true },
    outcome: { type: String, enum: VERIFICATION_LOG_OUTCOMES, required: true },
    message: { type: String, default: '', maxlength: 500 },
    detail_last4: { type: String, default: '' },
    test_mode: { type: Boolean, default: false },
    reference_id: { type: String, default: '', select: false },
    // When a sent Aadhaar OTP was verified or given up on; it is never verified twice.
    used_at: { type: Date, default: null },
    // Who did it: the person themselves, or the admin for a review or a settings change.
    actor_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

verificationLogSchema.index({ created_at: -1 });
// The daily vendor cap and the pending-OTP lookup: one person's recent calls of one kind.
verificationLogSchema.index({ user_id: 1, action: 1, created_at: -1 });

export type VerificationLogDoc = InferSchemaType<typeof verificationLogSchema> & { _id: unknown; created_at: Date };
export const VerificationLogModel = model('VerificationLog', verificationLogSchema);
