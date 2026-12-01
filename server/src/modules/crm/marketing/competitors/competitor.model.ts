import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import {
  COMPETITOR_STATUSES,
  DIMENSIONS,
  ITEM_KINDS,
  ORIGINS,
  READ_WAYS,
  SOURCE_KINDS,
  SOURCE_OWNERS,
  SOURCE_STATUSES,
} from './competitor.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

const weightsSchema = new Schema(Object.fromEntries(DIMENSIONS.map((key) => [key, { type: Number, min: 0, max: 100 }])), { _id: false });

/**
 * One line of Duncit's own work. What it is in words feeds the AI and the
 * internet search; its weights decide what a good score means for it.
 */
const businessSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    keywords: { type: [String], default: [] },
    cities: { type: [String], default: [] },
    /** Null: the weights of Settings. */
    weights: { type: weightsSchema, default: null },
    is_active: { type: Boolean, default: true, index: true },
    next_analysis_at: { type: Date, default: null, index: true },
    next_discovery_at: { type: Date, default: null, index: true },
    last_analysis_at: { type: Date, default: null },
    last_synced_at: { type: Date, default: null },
    /** Held while a sync, an analysis or a search of this business runs, so two never overlap. */
    sync_lock_until: { type: Date, default: null },
    analysis_lock_until: { type: Date, default: null },
    /** Why the last analysis failed; '' when it did not. */
    analysis_error: { type: String, default: '' },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
businessSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

/** What the AI made of everything read about one competitor, and from what it made it. */
const contextSchema = new Schema(
  {
    summary: { type: String, default: '' },
    positioning: { type: String, default: '' },
    audience: { type: String, default: '' },
    offers: { type: [String], default: [] },
    pricing: { type: String, default: '' },
    content_themes: { type: [String], default: [] },
    tone: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    recent_moves: { type: [String], default: [] },
    /** Hash of what was read; the AI is asked again only when it changes. */
    input_hash: { type: String, default: '' },
    updated_at: { type: Date, default: null },
  },
  { _id: false }
);

const competitorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    notes: { type: String, default: '' },
    city: { type: String, default: '' },
    logo_url: { type: String, default: '' },
    business_ids: { type: [String], default: [], index: true },
    status: { type: String, enum: COMPETITOR_STATUSES, default: 'ACTIVE', index: true },
    origin: { type: String, enum: ORIGINS, default: 'MANUAL' },
    context: { type: contextSchema, default: null },
    context_error: { type: String, default: '' },
    /** The sources and the last score, kept on the row so the table can sort by them. */
    source_count: { type: Number, default: 0 },
    failing_sources: { type: Number, default: 0 },
    last_score: { type: Number, default: null },
    last_synced_at: { type: Date, default: null },
    sync_lock_until: { type: Date, default: null },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
competitorSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const sourceSchema = new Schema(
  {
    owner: { type: String, enum: SOURCE_OWNERS, required: true },
    /** The competitor's id, or the business's id for Duncit's own. */
    owner_id: { type: String, required: true },
    kind: { type: String, enum: SOURCE_KINDS, required: true },
    /** The place itself (competitor.links sourceKey): the same place is saved once per owner. */
    key: { type: String, required: true },
    url: { type: String, default: '' },
    handle: { type: String, default: '' },
    label: { type: String, default: '' },
    origin: { type: String, enum: ORIGINS, default: 'MANUAL' },
    /** Duncit's own connected account, read from what the sync already stored. */
    social_account_id: { type: String, default: '' },
    is_active: { type: Boolean, default: true },
    /** Taken off by a person. The row stays, so a sync that finds the same account again does not bring it back. */
    removed_at: { type: Date, default: null },
    status: { type: String, enum: SOURCE_STATUSES, default: 'NEW', index: true },
    read_by: { type: String, enum: [...READ_WAYS, null], default: null },
    message: { type: String, default: '' },
    profile: { type: Schema.Types.Mixed, default: {} },
    metrics: { type: Schema.Types.Mixed, default: {} },
    facts: { type: Schema.Types.Mixed, default: {} },
    fails: { type: Number, default: 0 },
    last_synced_at: { type: Date, default: null },
    next_sync_at: { type: Date, default: null, index: true },
    created_by: { type: String, default: '' },
  },
  { timestamps, minimize: false }
);
sourceSchema.index({ owner: 1, owner_id: 1, key: 1 }, { unique: true });

/** A day's figures of one source: what the growth lines are drawn from. */
const snapshotSchema = new Schema(
  {
    source_id: { type: String, required: true },
    owner: { type: String, enum: SOURCE_OWNERS, required: true },
    owner_id: { type: String, required: true },
    /** 'yyyy-MM-dd' in the admin's time zone. */
    day: { type: String, required: true },
    followers: { type: Number, default: null },
    metrics: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps, minimize: false }
);
snapshotSchema.index({ source_id: 1, day: 1 }, { unique: true });
snapshotSchema.index({ owner: 1, owner_id: 1, day: 1 });

/** One post, video, page or message that was read. Public content only, purged after the settings' retention. */
const itemSchema = new Schema(
  {
    source_id: { type: String, required: true },
    owner: { type: String, enum: SOURCE_OWNERS, required: true },
    owner_id: { type: String, required: true },
    source_kind: { type: String, enum: SOURCE_KINDS, required: true },
    external_id: { type: String, required: true },
    kind: { type: String, enum: ITEM_KINDS, required: true },
    title: { type: String, default: '' },
    text: { type: String, default: '' },
    url: { type: String, default: '' },
    media_type: { type: String, default: '' },
    published_at: { type: Date, default: null },
    likes: { type: Number, default: null },
    comments: { type: Number, default: null },
    views: { type: Number, default: null },
    hashtags: { type: [String], default: [] },
    first_seen_at: { type: Date, required: true },
    last_seen_at: { type: Date, required: true },
    purge_at: { type: Date, required: true },
  },
  { timestamps, minimize: false }
);
itemSchema.index({ source_id: 1, external_id: 1 }, { unique: true });
itemSchema.index({ owner: 1, owner_id: 1, published_at: -1 });
itemSchema.index({ purge_at: 1 }, { expireAfterSeconds: 0 });

type WithId<T> = T & { _id: Types.ObjectId; created_at?: Date; updated_at?: Date };

export type CompetitorBusinessDoc = WithId<InferSchemaType<typeof businessSchema>>;
export type CompetitorDoc = WithId<InferSchemaType<typeof competitorSchema>>;
export type CompetitorContext = InferSchemaType<typeof contextSchema>;
export type CompetitorSourceDoc = WithId<InferSchemaType<typeof sourceSchema>>;
export type CompetitorSnapshotDoc = WithId<InferSchemaType<typeof snapshotSchema>>;
export type CompetitorItemDoc = WithId<InferSchemaType<typeof itemSchema>>;

export const CompetitorBusinessModel = model('CompetitorBusiness', businessSchema, 'competitor_businesses');
export const CompetitorModel = model('Competitor', competitorSchema, 'competitors');
export const CompetitorSourceModel = model('CompetitorSource', sourceSchema, 'competitor_sources');
export const CompetitorSnapshotModel = model('CompetitorSnapshot', snapshotSchema, 'competitor_snapshots');
export const CompetitorItemModel = model('CompetitorItem', itemSchema, 'competitor_items');
