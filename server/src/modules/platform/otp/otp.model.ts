import { Schema, model, type Types } from 'mongoose';

/** How a one-time code reaches the person it is proving. */
export const OTP_MEDIUMS = ['SMS', 'WHATSAPP', 'EMAIL'] as const;
export type OtpMedium = (typeof OTP_MEDIUMS)[number];

/** The mediums that address a phone number rather than a mailbox. */
export const isPhoneMedium = (medium: OtpMedium): boolean => medium !== 'EMAIL';

/**
 * What a challenge is proving.
 *
 * A purpose is not decoration: `verifyLatest` resolves a code against the
 * newest LIVE challenge for a phone number, so a signup code and an attendance
 * code for the same number must never be able to satisfy each other.
 */
export const OTP_PURPOSES = [
  'ATTENDANCE',
  'WHATSAPP_SIGNUP',
  // Changing the contact number on an account that already exists. Separate
  // from WHATSAPP_SIGNUP so a code minted during onboarding can never be spent
  // to move the number on a live account, and separate from each other so the
  // code proving a contact number cannot move the WhatsApp one instead.
  'PHONE_CHANGE',
  'WHATSAPP_CHANGE',
  // Recovering a forgotten password, on either channel. The first purpose that
  // could be addressed to a mailbox as well as to a number — which is why the
  // challenge below carries an `email` alongside the phone pair.
  'PASSWORD_RESET',
  // Signing in with a one-time code instead of a password, on either channel.
  // Separate from PASSWORD_RESET so a code minted to recover a password can
  // never be spent to open a session, and the other way round.
  'LOGIN',
  // Proving ONE of the extra people a multi-seat booking admits, at the door.
  // Deliberately not ATTENDANCE: a companion code is raised against the same
  // membership, so sharing the purpose would let it be spent as the buyer's own
  // attendance proof.
  'POD_COMPANION',
  // Proving the phone on a pet-store Cash-on-Delivery order before it is
  // booked. Its own purpose so a code minted for any sign-in or account change
  // can never place an order, and the other way round.
  'STORE_COD',
  // Opening Tech → Environment Variables. Mailed to the root admin, not to the
  // operator asking, so a signed-in session alone never reads a secret.
  'ENV_ACCESS',
  // A venue registering interest in the Venue Kit proves its mailbox, then
  // (optionally) its +91 mobile. Two purposes, so a code minted for the phone
  // can never stand in for the email proof, and neither can open an account.
  'VENUE_KIT_EMAIL',
  'VENUE_KIT_PHONE',
  // A visitor booking an onboarding meeting on an Earn with Duncit role page
  // proves their mailbox. Its own purpose so the proof can only book a meeting,
  // never sign anybody in or register Venue Kit interest.
  'EARN_MEETING_EMAIL',
  // A respondent proving their email at the end of an AUTH external survey on
  // duncit.com. Its own purpose so the proof only verifies a survey response.
  'EXTERNAL_SURVEY_EMAIL',
  // Proving the number ALREADY on an account (Verification page), over SMS and
  // over WhatsApp. Not PHONE_CHANGE / WHATSAPP_CHANGE: those store a new
  // number, and a code minted to confirm one must never move it.
  'PHONE_VERIFY',
  'WHATSAPP_VERIFY',
  // The emailed codes of a signed-in account, and the console sign-in code. Each
  // is its own purpose because the mail says what typing the code will do.
  'EMAIL_VERIFICATION',
  'EMAIL_CHANGE',
  'PASSWORD_CHANGE',
  'ACCOUNT_DELETION',
  'PORTAL_LOGIN',
] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

/** What happened when one medium was asked to carry a code. */
export const OTP_DELIVERY_STATUSES = ['SENT', 'STUBBED', 'FAILED'] as const;
export type OtpDeliveryStatus = (typeof OTP_DELIVERY_STATUSES)[number];

export interface IOtpDelivery {
  medium: OtpMedium;
  status: OtpDeliveryStatus;
  /** Why it was not really sent — blank on a genuine send. */
  reason: string;
}

/**
 * One outstanding one-time code.
 *
 * It lives in Redis (`otp.store.redis`). This collection is the fallback for when
 * Redis is not configured, down or full, so an outage never stops codes.
 *
 * The code is stored HASHED, exactly as a password would be: a challenge row is
 * readable by anything with database access, and a plaintext code there is the
 * whole verification given away.
 */
export interface IOtpChallenge {
  _id: Types.ObjectId;
  /** Which store holds it; absent on a raw database row. */
  store?: 'REDIS' | 'MONGO';
  purpose: OtpPurpose;
  /** Every medium the caller asked for — the request fans out to all of them. */
  mediums: OtpMedium[];
  deliveries: IOtpDelivery[];
  phone_extension: string;
  phone_number: string;
  /**
   * The mailbox this challenge is addressed to, '' when it is addressed to a
   * number. Exactly one of the two identifies a challenge — see `otpTargetKey`.
   */
  email: string;
  /**
   * What the challenge is found by when a destination alone is not enough: the
   * console a sign-in code opens, the account an address change belongs to. ''
   * means it is found by its mailbox or number.
   */
  scope: string;
  /** The name being proven alongside the number, '' when only the number is. */
  recipient_name: string;
  code_hash: string;
  /**
   * The request id MSG91 answered an SMS send with, '' when no SMS was really
   * sent. MSG91 generates the SMS code itself, so this id is what a typed code
   * is checked against there. select:false — with the auth key it is a way to
   * ask whether a code is right.
   */
  sms_request_id: string;
  /**
   * The sha256 of the one-shot grant minted when the code was accepted.
   *
   * Verifying and spending are two different moments for a password reset —
   * the code is checked, then the new password is typed — and the step between
   * them must not be re-openable by anybody who can guess an ObjectId. `''`
   * until a grant is minted, and select:false because it is a credential.
   */
  grant_hash: string;
  expires_at: Date;
  /** Set when the code is accepted: the code's own end, `expires_at` then being the proof's. */
  code_expires_at: Date | null;
  attempts: number;
  /** Codes sent in a row to this destination — what the next wait is read from. */
  send_count: number;
  verified_at: Date | null;
  /** Stamped when the flow that asked for the proof actually used it. A
   * verified challenge is single-use, or one OTP would mark a whole roster. */
  consumed_at: Date | null;
  /** Rate-limit anchor: when the last code for this challenge went out. */
  last_sent_at: Date;
  /** Whatever the purpose needs to bind the proof to (pod + membership ids). */
  context: Record<string, unknown>;
  requested_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const deliverySchema = new Schema<IOtpDelivery>(
  {
    medium: { type: String, enum: OTP_MEDIUMS, required: true },
    status: { type: String, enum: OTP_DELIVERY_STATUSES, required: true },
    reason: { type: String, default: '' },
  },
  { _id: false }
);

const otpChallengeSchema = new Schema<IOtpChallenge>(
  {
    purpose: { type: String, enum: OTP_PURPOSES, required: true, index: true },
    mediums: [{ type: String, enum: OTP_MEDIUMS }],
    deliveries: { type: [deliverySchema], default: [] },
    phone_extension: { type: String, default: '' },
    phone_number: { type: String, default: '', index: true },
    email: { type: String, default: '', lowercase: true, trim: true, index: true },
    scope: { type: String, default: '' },
    recipient_name: { type: String, default: '' },
    code_hash: { type: String, required: true },
    sms_request_id: { type: String, default: '', select: false },
    grant_hash: { type: String, default: '', select: false },
    // Mongo's TTL monitor drops the row an hour AFTER it expires rather than on
    // the dot, so a just-expired challenge can still answer "that code has
    // expired" instead of the misleading "no such challenge".
    expires_at: { type: Date, required: true, index: { expireAfterSeconds: 3600 } },
    code_expires_at: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    send_count: { type: Number, default: 1 },
    verified_at: { type: Date, default: null },
    consumed_at: { type: Date, default: null },
    last_sent_at: { type: Date, default: () => new Date() },
    context: { type: Schema.Types.Mixed, default: {} },
    requested_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// `verifyLatest` reads the newest live challenge for a purpose + destination.
otpChallengeSchema.index({ purpose: 1, phone_number: 1, created_at: -1 });
otpChallengeSchema.index({ purpose: 1, email: 1, created_at: -1 });

export const OtpChallengeModel = model<IOtpChallenge>('OtpChallenge', otpChallengeSchema);
