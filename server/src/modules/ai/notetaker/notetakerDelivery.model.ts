import { Schema, model, type Types } from 'mongoose';
import { DELIVERY_CHANNELS, DELIVERY_CONTENTS, DELIVERY_STATUSES, NOTETAKER_SOURCES, type DeliveryChannel, type DeliveryContent, type DeliveryStatus, type NotetakerSource } from './notetaker.constants';

/** One message a console's rule sends for one meeting to one recipient, and how it went. */
export interface NotetakerDeliveryFields {
  meeting_id: Types.ObjectId;
  source: NotetakerSource;
  rule_id: string;
  rule_label: string;
  channel: DeliveryChannel;
  content: DeliveryContent;
  /** An email address, a Slack channel or a WhatsApp number. */
  target: string;
  run_at: Date;
  status: DeliveryStatus;
  attempts: number;
  error: string;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type LeanNotetakerDelivery = NotetakerDeliveryFields & { _id: Types.ObjectId };

const deliverySchema = new Schema<NotetakerDeliveryFields>(
  {
    meeting_id: { type: Schema.Types.ObjectId, ref: 'NotetakerMeeting', required: true, index: true },
    source: { type: String, enum: NOTETAKER_SOURCES, required: true },
    rule_id: { type: String, required: true },
    rule_label: { type: String, default: '' },
    channel: { type: String, enum: DELIVERY_CHANNELS, required: true },
    content: { type: String, enum: DELIVERY_CONTENTS, required: true },
    target: { type: String, required: true },
    run_at: { type: Date, required: true },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    error: { type: String, default: '' },
    sent_at: { type: Date, default: null },
  },
  { collection: 'notetaker_deliveries', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// A rule sends to a recipient once per meeting: planning twice (notes made again, reviewed again) adds nothing twice.
deliverySchema.index({ meeting_id: 1, rule_id: 1, target: 1 }, { unique: true });
// The sender's claim: the oldest due message first.
deliverySchema.index({ status: 1, run_at: 1 });

export const NotetakerDeliveryModel = model<NotetakerDeliveryFields>('NotetakerDelivery', deliverySchema);
