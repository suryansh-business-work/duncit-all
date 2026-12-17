import { Schema, model, type Document, type Types } from 'mongoose';

/**
 * The POS's audit trail: one row per thing that moved money or needed an
 * approval — append-only, never updated or deleted. Built like the payment
 * event trail (failedPayment/paymentEvent): `data` passes the same sanitiser,
 * so a PIN, a key or a phone number can never be written here, and a fact that
 * may arrive twice (a retried request) carries a `dedupe_key` the unique index
 * absorbs.
 */

export const POS_EVENT_TYPES = [
  'ORDER_CREATED',
  'ORDER_MERGED',
  'ORDER_VOIDED',
  'LINE_VOIDED',
  'DISCOUNT_APPLIED',
  'PAYMENT_STARTED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_FAILED',
  'ORDER_PAID',
  'REFUND_REQUESTED',
  'REFUND_APPROVED',
  'REFUND_PROCESSED',
  'REFUND_REJECTED',
  'REFUND_FAILED',
  'SHIFT_OPENED',
  'SHIFT_CLOSED',
  'STAFF_SAVED',
  'STAFF_PIN_SET',
  'STAFF_REMOVED',
  'STAFF_PIN_LOCKED',
  'REGISTER_SAVED',
  'OFFLINE_SYNCED',
] as const;
export type PosEventType = (typeof POS_EVENT_TYPES)[number];

export interface PosEventActor {
  kind: 'OWNER' | 'DEVICE' | 'SYSTEM';
  /** "Owner", "Duncit staff", the device's name, or "System" for the sweep. */
  label: string;
  device_id: string;
  user_id: string;
  /** The manager whose PIN approved it, when one did. */
  approved_by_staff_id: string;
}

export interface IVenuePosEvent extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  order_id: Types.ObjectId | null;
  shift_id: Types.ObjectId | null;
  type: PosEventType;
  actor: PosEventActor;
  data: Record<string, string | number | boolean | null>;
  dedupe_key: string | null;
  created_at: Date;
}

const actorSchema = new Schema<PosEventActor>(
  {
    kind: { type: String, enum: ['OWNER', 'DEVICE', 'SYSTEM'], required: true },
    label: { type: String, default: '' },
    device_id: { type: String, default: '' },
    user_id: { type: String, default: '' },
    approved_by_staff_id: { type: String, default: '' },
  },
  { _id: false }
);

const venuePosEventSchema = new Schema<IVenuePosEvent>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    order_id: { type: Schema.Types.ObjectId, ref: 'VenuePosOrder', default: null },
    shift_id: { type: Schema.Types.ObjectId, ref: 'VenueShift', default: null },
    type: { type: String, enum: POS_EVENT_TYPES, required: true },
    actor: { type: actorSchema, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    dedupe_key: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'venue_pos_events' }
);

// One order's trail, oldest first; a venue's trail, newest first.
venuePosEventSchema.index({ order_id: 1, created_at: 1 });
venuePosEventSchema.index({ venue_id: 1, created_at: -1 });
// One row per repeatable fact. PARTIAL so the many events with no key never collide.
venuePosEventSchema.index({ dedupe_key: 1 }, { unique: true, partialFilterExpression: { dedupe_key: { $type: 'string' } } });

export const VenuePosEventModel = model<IVenuePosEvent>('VenuePosEvent', venuePosEventSchema);
