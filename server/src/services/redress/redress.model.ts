import { Schema, type Document, type SchemaDefinition, type Types } from 'mongoose';

/**
 * What every grievance record holds, whoever it was raised with.
 *
 * Duncit's grievances and the pet store's complaints are two separate queues in
 * two separate collections, with their own officer, numbers and staff. Only the
 * SHAPE of a complaint is shared, because the law puts the same duties on both:
 * acknowledge it with a copy, decide it inside the limit, and say why.
 */
export type RedressStatus = 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';
export const REDRESS_STATUSES: RedressStatus[] = ['RECEIVED', 'IN_REVIEW', 'RESOLVED', 'REJECTED'];
export const OPEN_REDRESS_STATUSES: RedressStatus[] = ['RECEIVED', 'IN_REVIEW'];

/** One thing that happened to a complaint. Appended, never edited. */
export interface RedressEvent {
  status: RedressStatus;
  note: string;
  by: Types.ObjectId | null;
  at: Date;
}

export interface RedressRecord extends Document {
  _id: Types.ObjectId;
  grievance_no: string | null;
  /** Set when a signed-in person raised it; null for a visitor. */
  user_id: Types.ObjectId | null;
  name: string;
  email: string;
  phone: string;
  subject: string;
  description: string;
  status: RedressStatus;
  /** The answer. It is emailed to the complainant when the complaint closes. */
  resolution: string;
  resolved_at: Date | null;
  handled_by: Types.ObjectId | null;
  /** When the acknowledgement, with its copy of the complaint, went out. */
  acknowledged_at: Date | null;
  /** When staff were warned that the time limit is close. */
  due_alerted_at: Date | null;
  events: RedressEvent[];
  created_at: Date;
  updated_at: Date;
}

const redressEventSchema = new Schema<RedressEvent>(
  {
    status: { type: String, enum: REDRESS_STATUSES, required: true },
    note: { type: String, default: '', maxlength: 5000 },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

/** The shared fields, spread into each desk's own schema. */
export const redressFields = (): SchemaDefinition => ({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200, index: true },
  phone: { type: String, default: '', trim: true, maxlength: 30 },
  subject: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  status: { type: String, enum: REDRESS_STATUSES, default: 'RECEIVED', index: true },
  resolution: { type: String, default: '', trim: true, maxlength: 5000 },
  resolved_at: { type: Date, default: null },
  handled_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  acknowledged_at: { type: Date, default: null },
  due_alerted_at: { type: Date, default: null },
  events: { type: [redressEventSchema], default: [] },
});
