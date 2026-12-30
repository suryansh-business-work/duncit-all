import { Schema, model, Types, type Document } from 'mongoose';
import {
  BENEFICIARY_KINDS,
  COMMISSION_COMPONENTS,
  MAX_PODS_PER_MEMBER,
  OFFER_STATUSES,
  type BeneficiaryKind,
  type CommissionComponent,
  type CommissionOfferStatus,
} from './commissionOffer.rules';
import { copiedInTransaction } from '@utils/copiedInTransaction';

/** A Loyalty campaign: what Duncit gives up, for how many pods, and when. */
export interface ICommissionOffer extends Document {
  name: string;
  description: string;
  status: CommissionOfferStatus;
  /** Percent off each chosen Duncit line; 100 = Duncit takes nothing. */
  discount_pct: number;
  components: CommissionComponent[];
  /** How many pods each host / venue may use it on. */
  pods_per_member: number;
  /** Pods created between these two instants use it. */
  starts_at: Date;
  ends_at: Date;
  notify_email: boolean;
  notify_whatsapp: boolean;
  /** When it first went ACTIVE. */
  published_at: Date | null;
  created_by: Types.ObjectId | null;
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const offerSchema = new Schema<ICommissionOffer>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    status: { type: String, enum: OFFER_STATUSES, default: 'DRAFT' },
    discount_pct: { type: Number, required: true, min: 1, max: 100 },
    components: {
      type: [{ type: String, enum: COMMISSION_COMPONENTS }],
      validate: (list: unknown[]) => list.length > 0,
    },
    pods_per_member: { type: Number, required: true, min: 1, max: MAX_PODS_PER_MEMBER },
    starts_at: { type: Date, required: true },
    ends_at: { type: Date, required: true },
    notify_email: { type: Boolean, default: true },
    notify_whatsapp: { type: Boolean, default: true },
    published_at: { type: Date, default: null },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
offerSchema.index({ status: 1, starts_at: 1, ends_at: 1 });
offerSchema.index({ created_at: -1 });

/** How one message to one member went. */
export const MESSAGE_STATES = ['PENDING', 'SENT', 'SKIPPED', 'FAILED'] as const;
export type MessageState = (typeof MESSAGE_STATES)[number];

/** A host or a venue a campaign was given to. */
export interface ICommissionOfferMember extends Document {
  offer_id: Types.ObjectId;
  kind: BeneficiaryKind;
  /** The host, or the venue's owner — who is told, and whose offer it is. */
  user_id: Types.ObjectId;
  /** The venue, on a VENUE member; null on a HOST one. */
  venue_id: Types.ObjectId | null;
  status: 'ACTIVE' | 'REMOVED';
  /** Pods this member has used it on. Moved only by a conditional $inc. */
  pods_used: number;
  added_by: Types.ObjectId | null;
  added_at: Date;
  removed_at: Date | null;
  email_state: MessageState;
  whatsapp_state: MessageState;
  in_app_state: MessageState;
  message_error: string;
  /** When a sender took this member, so two senders never message them twice. */
  message_claimed_at: Date | null;
  /** When every message reached its end; null while any is still to go out. */
  messaged_at: Date | null;
  message_attempts: number;
  created_at: Date;
  updated_at: Date;
}

const messageState = { type: String, enum: MESSAGE_STATES, default: 'PENDING' } as const;

const memberSchema = new Schema<ICommissionOfferMember>(
  {
    offer_id: { type: Schema.Types.ObjectId, ref: 'CommissionOffer', required: true },
    kind: { type: String, enum: BENEFICIARY_KINDS, required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', default: null },
    status: { type: String, enum: ['ACTIVE', 'REMOVED'], default: 'ACTIVE' },
    pods_used: { type: Number, default: 0, min: 0 },
    added_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    added_at: { type: Date, default: Date.now },
    removed_at: { type: Date, default: null },
    email_state: messageState,
    whatsapp_state: messageState,
    in_app_state: messageState,
    message_error: { type: String, default: '', maxlength: 500 },
    message_claimed_at: { type: Date, default: null },
    messaged_at: { type: Date, default: null },
    message_attempts: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
// One membership per host (or venue) per campaign: adding them again reopens it.
memberSchema.index({ offer_id: 1, kind: 1, user_id: 1, venue_id: 1 }, { unique: true });
// "What offers does this host / this venue hold" — read on every Create a Pod.
memberSchema.index({ user_id: 1, kind: 1, status: 1 });
memberSchema.index({ venue_id: 1, kind: 1, status: 1 });
// The message sender's queue.
memberSchema.index({ messaged_at: 1, message_claimed_at: 1 });

export type UsageStatus = 'RESERVED' | 'REDEEMED' | 'RELEASED';

/** One pod's use of one offer, and — once the pod settles — what it cost Duncit. */
export interface ICommissionOfferUsage extends Document {
  offer_id: Types.ObjectId;
  member_id: Types.ObjectId;
  kind: BeneficiaryKind;
  user_id: Types.ObjectId;
  venue_id: Types.ObjectId | null;
  pod_id: Types.ObjectId;
  pod_title: string;
  discount_pct: number;
  components: CommissionComponent[];
  /** RESERVED: the pod has it. REDEEMED: the pod settled. RELEASED: given back. */
  status: UsageStatus;
  /** False once released — what the one-per-pod index reads. */
  live: boolean;
  reserved_at: Date;
  settled_at: Date | null;
  released_at: Date | null;
  release_reason: string;
  /** The settlement's basis, and what the host and the venue were paid. */
  pod_revenue: number;
  host_receives: number;
  venue_receives: number;
  waived_platform_fee: number;
  waived_host_commission: number;
  waived_venue_commission: number;
  waived_club_admin: number;
  /** Platform fee + both commissions Duncit did not earn. */
  waived_duncit: number;
  created_at: Date;
  updated_at: Date;
}

const rupees = { type: Number, default: 0 } as const;

const usageSchema = new Schema<ICommissionOfferUsage>(
  {
    offer_id: { type: Schema.Types.ObjectId, ref: 'CommissionOffer', required: true },
    member_id: { type: Schema.Types.ObjectId, ref: 'CommissionOfferMember', required: true },
    kind: { type: String, enum: BENEFICIARY_KINDS, required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', default: null },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true },
    pod_title: { type: String, default: '' },
    discount_pct: { type: Number, required: true },
    components: { type: [{ type: String, enum: COMMISSION_COMPONENTS }], default: [] },
    status: { type: String, enum: ['RESERVED', 'REDEEMED', 'RELEASED'], default: 'RESERVED' },
    live: { type: Boolean, default: true },
    reserved_at: { type: Date, default: Date.now },
    settled_at: { type: Date, default: null },
    released_at: { type: Date, default: null },
    release_reason: { type: String, default: '' },
    pod_revenue: rupees,
    host_receives: rupees,
    venue_receives: rupees,
    waived_platform_fee: rupees,
    waived_host_commission: rupees,
    waived_venue_commission: rupees,
    waived_club_admin: rupees,
    waived_duncit: rupees,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
usageSchema.plugin(copiedInTransaction);
// A pod carries at most one live HOST offer and one live VENUE offer.
usageSchema.index(
  { pod_id: 1, kind: 1 },
  { unique: true, name: 'one_live_offer_per_pod_kind', partialFilterExpression: { live: true } }
);
usageSchema.index({ offer_id: 1, status: 1, reserved_at: -1 });
usageSchema.index({ member_id: 1 });
usageSchema.index({ status: 1, settled_at: -1 });

export const CommissionOfferModel = model<ICommissionOffer>('CommissionOffer', offerSchema);
export const CommissionOfferMemberModel = model<ICommissionOfferMember>('CommissionOfferMember', memberSchema);
export const CommissionOfferUsageModel = model<ICommissionOfferUsage>('CommissionOfferUsage', usageSchema);
