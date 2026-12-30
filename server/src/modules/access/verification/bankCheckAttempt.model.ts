import { Schema, model, type Types } from 'mongoose';
import { copiedInTransaction } from '@utils/copiedInTransaction';

/**
 * One ₹1 bank check — written BEFORE Razorpay is called, so every check that
 * could have cost money is counted against the daily cap and leaves a trail,
 * whether Razorpay answered, refused or timed out.
 *
 * Only the last four digits of the destination are kept here: the verification
 * row holds the account itself, and this log is read by people auditing spend.
 */
export const BANK_CHECK_ATTEMPT_STATES = ['STARTED', 'COMPLETED', 'FAILED'] as const;
export type BankCheckAttemptState = (typeof BANK_CHECK_ATTEMPT_STATES)[number];

/** Where the checked account is saved: a person's own verification, or a partner record. */
export const BANK_CHECK_SOURCES = ['USER', 'HOST', 'VENUE', 'ECOMM_BRAND', 'CLUB_ADMIN'] as const;
export type BankCheckSource = (typeof BANK_CHECK_SOURCES)[number];
export const BANK_CHECK_VERDICTS = ['', 'MATCHED', 'MISMATCH', 'FAILED'] as const;
export type BankCheckVerdictName = (typeof BANK_CHECK_VERDICTS)[number];

export interface IBankCheckAttempt {
  _id: Types.ObjectId;
  /** The person the account belongs to. */
  user_id: Types.ObjectId;
  source: BankCheckSource;
  /** The partner record checked; null for a person's own verification. */
  record_id: Types.ObjectId | null;
  record_label: string;
  /** The holder name that was on file, which the bank's answer is compared with. */
  account_holder_name: string;
  ifsc_code: string;
  /** Fingerprint of the destination and holder, so edited details read as unverified. */
  destination_hash: string;
  initiated_by: Types.ObjectId | null;
  verdict: BankCheckVerdictName;
  payout_method: string;
  destination_last4: string;
  state: BankCheckAttemptState;
  razorpay_contact_id: string;
  razorpay_fund_account_id: string;
  razorpay_validation_id: string;
  account_status: string;
  registered_name: string;
  failure_reason: string;
  created_at: Date;
  completed_at: Date | null;
}

const bankCheckAttemptSchema = new Schema<IBankCheckAttempt>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    source: { type: String, enum: BANK_CHECK_SOURCES, default: 'USER' },
    record_id: { type: Schema.Types.ObjectId, default: null },
    record_label: { type: String, default: '', maxlength: 200 },
    account_holder_name: { type: String, default: '', maxlength: 120 },
    ifsc_code: { type: String, default: '' },
    destination_hash: { type: String, default: '' },
    initiated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verdict: { type: String, enum: BANK_CHECK_VERDICTS, default: '' },
    payout_method: { type: String, required: true },
    destination_last4: { type: String, default: '' },
    state: { type: String, enum: BANK_CHECK_ATTEMPT_STATES, default: 'STARTED' },
    razorpay_contact_id: { type: String, default: '' },
    razorpay_fund_account_id: { type: String, default: '' },
    razorpay_validation_id: { type: String, default: '' },
    account_status: { type: String, default: '' },
    registered_name: { type: String, default: '' },
    failure_reason: { type: String, default: '', maxlength: 500 },
    completed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
bankCheckAttemptSchema.plugin(copiedInTransaction);

// The daily cap counts a user's attempts since a moment.
bankCheckAttemptSchema.index({ user_id: 1, created_at: -1 });
bankCheckAttemptSchema.index({ razorpay_validation_id: 1 }, { sparse: true });
// A record's latest check, and the Finance list, newest first.
bankCheckAttemptSchema.index({ source: 1, record_id: 1, created_at: -1 });
bankCheckAttemptSchema.index({ created_at: -1 });
// One paid check in flight per record: the second of two quick clicks fails to insert.
bankCheckAttemptSchema.index(
  { source: 1, record_id: 1 },
  { unique: true, name: 'one_running_check_per_record', partialFilterExpression: { state: 'STARTED', record_id: { $type: 'objectId' } } }
);

export const BankCheckAttemptModel = model<IBankCheckAttempt>('BankCheckAttempt', bankCheckAttemptSchema);
