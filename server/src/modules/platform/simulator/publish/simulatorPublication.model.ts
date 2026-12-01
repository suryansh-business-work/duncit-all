import { Schema, model, type Document } from 'mongoose';
import { ACTOR_KINDS, PUBLICATION_TARGETS, type ActorKind, type PublicationTarget } from '../simulator.constants';

export const PUBLICATION_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'PUBLISHING', 'PUBLISHED', 'HANDED_OVER', 'FAILED', 'REPLACED', 'UNPUBLISHED'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/**
 * One finished video on its way out, and everything that was decided about it.
 * A row is never reused: a new version of a tutorial is a new row that replaces
 * the one before it, so what members once saw can always be traced.
 */
export interface ISimulatorPublication extends Document {
  target: PublicationTarget;
  status: PublicationStatus;
  render_id: string;
  project_id: string;
  title: string;
  description: string;
  /** Support Learnings: its topic, language and place. */
  topic: string;
  language: string;
  sort_order: number;
  audience: string;
  application_role: string;
  application_version: string;
  /** Social: the words posted with it. */
  caption: string;
  duration_ms: number;
  version: number;
  replaces_id: string;
  /** Where the public copy is, once there is one. */
  video_url: string;
  thumbnail_url: string;
  tutorial_id: string;
  social_post_id: string;
  requested_by_id: string;
  requested_kind: ActorKind;
  reviewer_id: string;
  review_note: string;
  reviewed_at: Date | null;
  published_by_id: string;
  published_at: Date | null;
  error_code: string;
  error_message: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true };
const date = { type: Date, default: null };

const simulatorPublicationSchema = new Schema<ISimulatorPublication>(
  {
    target: { type: String, enum: PUBLICATION_TARGETS, required: true },
    status: { type: String, enum: PUBLICATION_STATUSES, default: 'DRAFT' },
    render_id: { type: String, required: true },
    project_id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: text,
    topic: text,
    language: text,
    sort_order: { type: Number, default: 0 },
    audience: text,
    application_role: text,
    application_version: text,
    caption: text,
    duration_ms: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    replaces_id: text,
    video_url: text,
    thumbnail_url: text,
    tutorial_id: text,
    social_post_id: text,
    requested_by_id: { type: String, required: true },
    requested_kind: { type: String, enum: ACTOR_KINDS, required: true },
    reviewer_id: text,
    review_note: text,
    reviewed_at: date,
    published_by_id: text,
    published_at: date,
    error_code: text,
    error_message: text,
  },
  { collection: 'simulator_publications', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorPublicationSchema.index({ status: 1, created_at: -1 });
simulatorPublicationSchema.index({ project_id: 1, created_at: -1 });
simulatorPublicationSchema.index({ tutorial_id: 1 });

export const SimulatorPublicationModel = model<ISimulatorPublication>('SimulatorPublication', simulatorPublicationSchema);
