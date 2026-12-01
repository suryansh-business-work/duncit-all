import { Schema, model } from 'mongoose';

/** The messaging limit Meta's webhook last reported for a WhatsApp account, exactly as it wrote it (`TIER_2K`, `2000`). */
export interface WaMessagingLimit {
  waba_id: string;
  limit: string;
  /** The webhook field it came in. */
  field: string;
  reported_at: Date;
}

const schema = new Schema<WaMessagingLimit>({
  waba_id: { type: String, required: true, unique: true },
  limit: { type: String, required: true },
  field: { type: String, required: true },
  reported_at: { type: Date, required: true },
});

export const WaMessagingLimitModel = model<WaMessagingLimit>('WaMessagingLimit', schema);
