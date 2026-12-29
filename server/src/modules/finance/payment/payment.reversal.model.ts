import { Schema, model, Types, type Document } from 'mongoose';
import type { PaymentReleaseKind } from '@modules/finance/finance/paymentRelease.model';
import { copiedInTransaction } from '@utils/copiedInTransaction';

/** One payout already made for the pod when its booking was refunded. */
export interface IReversalPayout {
  release_id: string;
  kind: PaymentReleaseKind;
  amount: number;
  released_at: Date | null;
}

/**
 * A booking Finance refunded, linked to the payouts already made for its pod.
 * One per payment. It moves no money and is not a GST credit note: it says what
 * went out before the refund, so the difference can be recovered or written off.
 */
export interface IPaymentReversal extends Document {
  payment_doc_id: Types.ObjectId;
  /** The payment's own reference (Payment.payment_id). */
  payment_id: string;
  invoice_no: string | null;
  pod_id: Types.ObjectId | null;
  amount: number;
  reason: string | null;
  reversed_by: Types.ObjectId | null;
  payouts: IReversalPayout[];
  created_at: Date;
}

const paymentReversalSchema = new Schema<IPaymentReversal>(
  {
    payment_doc_id: { type: Schema.Types.ObjectId, ref: 'Payment', required: true, unique: true },
    payment_id: { type: String, required: true },
    invoice_no: { type: String, default: null },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', default: null, index: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, default: null },
    reversed_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    payouts: [
      {
        _id: false,
        release_id: { type: String, required: true },
        kind: { type: String, required: true },
        amount: { type: Number, required: true },
        released_at: { type: Date, default: null },
      },
    ],
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
paymentReversalSchema.plugin(copiedInTransaction);

export const PaymentReversalModel = model<IPaymentReversal>('PaymentReversal', paymentReversalSchema);
