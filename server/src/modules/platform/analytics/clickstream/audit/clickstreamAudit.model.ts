import { Schema, model, type Document } from 'mongoose';

/**
 * Who did what in Clickstream & Behaviour, and why (spec §19): every
 * configuration change, every look at one person's data, every export, every
 * deletion, every refusal. Config documents are diffed by the global table
 * change log too; this log adds the reads, the reason and the outcome, which a
 * diff cannot carry.
 *
 * Kept two years (TTL), longer than any data it describes.
 */

export const AUDIT_CATEGORIES = ['CONFIG', 'DATA_ACCESS', 'EXPORT', 'DELETION', 'SCHEDULER', 'SECURITY', 'ACCESS'] as const;
export type ClickstreamAuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_OUTCOMES = ['OK', 'DENIED', 'FAILED'] as const;
export type ClickstreamAuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const ACTOR_KINDS = ['HUMAN', 'AI', 'SYSTEM'] as const;
export type ClickstreamActorKind = (typeof ACTOR_KINDS)[number];

export interface IClickstreamAudit extends Document {
  category: ClickstreamAuditCategory;
  action: string;
  outcome: ClickstreamAuditOutcome;
  actor_id: string;
  actor_kind: ClickstreamActorKind;
  reason: string;
  /** What was touched: a user id, a session, filters, a job id — never event content. */
  scope: Record<string, unknown>;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  message: string;
  environment: string;
  created_at: Date;
}

const TWO_YEARS_SECONDS = 2 * 365 * 24 * 60 * 60;

const auditSchema = new Schema<IClickstreamAudit>(
  {
    category: { type: String, enum: AUDIT_CATEGORIES, required: true },
    action: { type: String, required: true, maxlength: 120 },
    outcome: { type: String, enum: AUDIT_OUTCOMES, default: 'OK' },
    actor_id: { type: String, default: '' },
    actor_kind: { type: String, enum: ACTOR_KINDS, default: 'HUMAN' },
    reason: { type: String, default: '', maxlength: 500 },
    scope: { type: Schema.Types.Mixed, default: {} },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    message: { type: String, default: '', maxlength: 1000 },
    environment: { type: String, default: '' },
  },
  { collection: 'clickstream_audit_logs', timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);

auditSchema.index({ category: 1, created_at: -1 });
auditSchema.index({ actor_id: 1, created_at: -1 });
auditSchema.index({ created_at: 1 }, { expireAfterSeconds: TWO_YEARS_SECONDS });

export const ClickstreamAuditModel = model<IClickstreamAudit>('ClickstreamAudit', auditSchema);
