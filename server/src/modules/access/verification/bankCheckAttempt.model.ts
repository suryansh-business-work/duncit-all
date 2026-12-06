import { Schema, model, type Types } from 'mongoose';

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

export interface IBankCheckAttempt {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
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

// The daily cap counts a user's attempts since a moment.
bankCheckAttemptSchema.index({ user_id: 1, created_at: -1 });
bankCheckAttemptSchema.index({ razorpay_validation_id: 1 }, { sparse: true });

export const BankCheckAttemptModel = model<IBankCheckAttempt>('BankCheckAttempt', bankCheckAttemptSchema);
