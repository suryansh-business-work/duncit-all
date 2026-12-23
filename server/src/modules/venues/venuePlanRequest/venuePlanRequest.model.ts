import { Schema, model, type Document, type Types } from 'mongoose';
import { PAID_VENUE_PLANS, type PaidVenuePlanKey } from '@modules/venues/venuePlan/venuePlan.constants';

/** How far the venues team has taken one request. */
export const VENUE_PLAN_REQUEST_STATUSES = ['NEW', 'CONTACTED', 'CONVERTED', 'NOT_INTERESTED'] as const;
export type VenuePlanRequestStatus = (typeof VENUE_PLAN_REQUEST_STATUSES)[number];

/** Where a request came from — decided by the server, never by the payload. Only the website form today. */
export const VENUE_PLAN_REQUEST_SOURCES = ['WEBSITE'] as const;
export type VenuePlanRequestSource = (typeof VENUE_PLAN_REQUEST_SOURCES)[number];

/**
 * One "Contact for purchase" request from duncit.com/solutions/plans.
 *
 * Every submission is its own row: a venue may ask about two plans, or ask
 * again a month later, and the team works each request on its own. Only an
 * identical request sent again within a few minutes (a double click) is
 * folded into the first — see `venuePlanRequestService.submit`.
 */
export interface IVenuePlanRequest extends Document {
  _id: Types.ObjectId;
  plan: PaidVenuePlanKey;
  name: string;
  email: string;
  phone_extension: string;
  phone_number: string;
  description: string;
  source: VenuePlanRequestSource;
  status: VenuePlanRequestStatus;
  /** The team's own note on the request; '' until somebody writes one. */
  note: string;
  created_at: Date;
  updated_at: Date;
}

const venuePlanRequestSchema = new Schema<IVenuePlanRequest>(
  {
    plan: { type: String, enum: PAID_VENUE_PLANS, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone_extension: { type: String, required: true },
    phone_number: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    source: { type: String, enum: VENUE_PLAN_REQUEST_SOURCES, default: 'WEBSITE' },
    status: { type: String, enum: VENUE_PLAN_REQUEST_STATUSES, default: 'NEW' },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// The console opens newest-first and filters by status inside that order.
venuePlanRequestSchema.index({ status: 1, created_at: -1 });
venuePlanRequestSchema.index({ created_at: -1 });
// Not unique: one mailbox may send many requests. Also serves the double-click check.
venuePlanRequestSchema.index({ email: 1, created_at: -1 });

export const VenuePlanRequestModel = model<IVenuePlanRequest>('VenuePlanRequest', venuePlanRequestSchema);
