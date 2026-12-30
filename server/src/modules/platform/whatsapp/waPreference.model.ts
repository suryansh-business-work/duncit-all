import mongoose, { Schema, type Types } from 'mongoose';
import { EMAIL_LOG_SOURCES, type EmailLogSource } from '@modules/content/emailLog/emailLog.model';
import {
  CONSENT_PROOF_SOURCES,
  OPT_OUT_REASONS,
  PREFERENCE_TRIGGERS,
  type ConsentProofSource,
  type OptOutReason,
  type PreferenceTrigger,
} from '@modules/content/mailPreference/preferenceChange';
import { WA_OPTIONAL_CATEGORIES } from './whatsapp.events';

/**
 * Who has switched WhatsApp off, keyed by the NUMBER rather than the account.
 *
 * Not a field on the user and not a category on `MailPreference`, for reasons
 * that are structural rather than stylistic:
 *  - `MailPreference` is keyed `email` unique, and a marketing blast can reach
 *    typed-in numbers that belong to no account at all — those people have no
 *    address to file an opt-out under, and they are exactly the ones who most
 *    need one;
 *  - channel and kind are different axes. "WhatsApp off, marketing email on" is
 *    a real preference, and a `'whatsapp'` member inside `opted_out` cannot
 *    express it;
 *  - Meta enforces consent per phone number, which is what this collection is.
 *
 * Only opt-OUTs are stored. An absent document means opted in, which keeps the
 * send-path lookup to a single indexed read.
 */
export interface IWaPreference {
  _id: Types.ObjectId;
  /** Digits-only country code + number — exactly what `destinationFor` returns. */
  destination: string;
  user_id: Types.ObjectId | null;
  opted_out: string[];
  created_at: Date;
  updated_at: Date;
}

const waPreferenceSchema = new Schema<IWaPreference>(
  {
    destination: { type: String, required: true, unique: true, trim: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    opted_out: { type: [String], default: [], enum: WA_OPTIONAL_CATEGORIES as unknown as string[] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const WaPreferenceModel =
  (mongoose.models.WaPreference as mongoose.Model<IWaPreference>) ||
  mongoose.model<IWaPreference>('WaPreference', waPreferenceSchema);

/**
 * Every switch a person flipped, kept forever.
 *
 * A current-state-only model throws away the answer to "when did they opt out,
 * and from which screen" the moment they opt back in — the same reason
 * `MailPreferenceEvent` exists.
 */
export interface IWaPreferenceEvent {
  _id: Types.ObjectId;
  destination: string;
  user_id: Types.ObjectId | null;
  category: string;
  /** true = switched back on. */
  enabled: boolean;
  /** The surface the change was made from. Null on rows from before it was recorded. */
  source: EmailLogSource | null;
  source_detail: string;
  /** What the person did. Empty on rows from before it was recorded. */
  trigger: PreferenceTrigger | '';
  /** Why, when they chose to say. Only ever on an opt-out. */
  reason: OptOutReason | '';
  reason_at: Date | null;
  /** Marketing only: the words they said yes to, and their fingerprint. Empty on a no, and where none were shown. */
  wording: string;
  wording_version: string;
  /** Only on an answer the team recorded: how it was given, the evidence, and who wrote it down. */
  proof_source: ConsentProofSource | '';
  proof: string;
  recorded_by: string;
  created_at: Date;
}

const waPreferenceEventSchema = new Schema<IWaPreferenceEvent>(
  {
    destination: { type: String, required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    category: { type: String, required: true, index: true },
    enabled: { type: Boolean, required: true },
    source: { type: String, enum: [...EMAIL_LOG_SOURCES, null], default: null },
    source_detail: { type: String, default: '' },
    trigger: { type: String, enum: [...PREFERENCE_TRIGGERS, ''], default: '', index: true },
    reason: { type: String, enum: [...OPT_OUT_REASONS, ''], default: '', index: true },
    reason_at: { type: Date, default: null },
    wording: { type: String, default: '' },
    wording_version: { type: String, default: '' },
    proof_source: { type: String, enum: [...CONSENT_PROOF_SOURCES, ''], default: '' },
    proof: { type: String, default: '' },
    recorded_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

waPreferenceEventSchema.index({ created_at: -1 });
waPreferenceEventSchema.index({ destination: 1, created_at: -1 });

export const WaPreferenceEventModel =
  (mongoose.models.WaPreferenceEvent as mongoose.Model<IWaPreferenceEvent>) ||
  mongoose.model<IWaPreferenceEvent>('WaPreferenceEvent', waPreferenceEventSchema);
