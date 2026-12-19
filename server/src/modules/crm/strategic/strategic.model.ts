import { Schema, model, type InferSchemaType } from 'mongoose';
import {
  CENTRE_KINDS,
  DEFAULT_WEIGHTS,
  EVENT_STATES,
  JOB_PHASES,
  LOCATION_PRECISIONS,
  LOCATION_SOURCES,
  ONBOARDING_STATUSES,
  RECORD_TYPES,
  RESEARCH_STATUSES,
  STRATEGIC_TYPES,
} from './strategic.constants';

/**
 * Strategic Onboarding's own collections. They hold connections, jobs and
 * evidence, plus just enough of a host, venue or community to list and sort it.
 * The record itself stays where it lives (partner, CRM lead or Lead Research
 * candidate) and is read from there: contacts are never copied here.
 */

const stamps = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false } as const;
const actorSchema = new Schema({ id: { type: String, default: null }, name: { type: String, default: '' } }, { _id: false });

const pointSchema = new Schema(
  // GeoJSON order: longitude, latitude.
  { type: { type: String, enum: ['Point'], required: true }, coordinates: { type: [Number], required: true } },
  { _id: false }
);

/** Where an entity is, and why we believe it. */
const placeSchema = new Schema(
  {
    address: { type: String, default: '' },
    district: { type: String, default: '' },
    state: { type: String, default: '' },
    postal_code: { type: String, default: '' },
    precision: { type: String, enum: LOCATION_PRECISIONS, required: true },
    source: { type: String, enum: LOCATION_SOURCES, required: true },
    centre_kind: { type: String, enum: CENTRE_KINDS, required: true },
    /** The venue an event-history point belongs to, or the listing it was read from. */
    label: { type: String, default: '' },
    verified_at: { type: Date, required: true },
  },
  { _id: false }
);

const eventSchema = new Schema(
  {
    title: { type: String, required: true },
    date: { type: Date, default: null },
    place: { type: String, default: '' },
    price: { type: Number, default: null },
    state: { type: String, enum: EVENT_STATES, required: true },
    source_url: { type: String, default: '' },
    /** The words on the page that say so. */
    quote: { type: String, default: '' },
  },
  { _id: false }
);

/** Facts research proved that no structured CRM column holds. */
const factsSchema = new Schema(
  {
    events: { type: [eventSchema], default: [] },
    avg_ticket_price: { type: Number, default: null },
    hourly_charge: { type: Number, default: null },
    per_person_price: { type: Number, default: null },
    minimum_spend: { type: Number, default: null },
    capacity_min: { type: Number, default: null },
    capacity_max: { type: Number, default: null },
    member_count: { type: Number, default: null },
    booking_links: { type: [String], default: [] },
    maps_url: { type: String, default: '' },
  },
  { _id: false }
);

const entitySchema = new Schema(
  {
    entity_type: { type: String, enum: RECORD_TYPES, required: true },
    /** Host, Venue or Club id. */
    partner_id: { type: String, default: null },
    lead_id: { type: String, default: null },
    candidate_id: { type: String, default: null },
    /** The Duncit accounts behind a partner: the host, the venue's owner, the club's admins. */
    user_ids: { type: [String], default: [] },
    name: { type: String, required: true, trim: true },
    /** What the tables show: the narrowest category names known. */
    category: { type: String, default: '' },
    super_category_id: { type: String, default: null },
    category_ids: { type: [String], default: [] },
    /** Lower-case category names and interests, which category fit is read from. */
    topics: { type: [String], default: [] },
    city: { type: String, default: '', trim: true },
    area: { type: String, default: '', trim: true },
    geo: { type: pointSchema, default: undefined },
    place: { type: placeSchema, default: null },
    onboarding_status: { type: String, enum: ONBOARDING_STATUSES, default: 'NOT_ONBOARDED' },
    /** True while another record shares its website or Instagram but sits elsewhere. */
    identity_pending: { type: Boolean, default: false },
    identity_note: { type: String, default: '' },
    facts: { type: factsSchema, default: () => ({}) },
    quality_score: { type: Number, default: null },
    qualification: { type: String, default: '' },
    research_status: { type: String, enum: RESEARCH_STATUSES, default: 'NEVER' },
    last_researched_at: { type: Date, default: null },
    last_job_id: { type: String, default: null },
    connections: { type: Number, default: 0 },
    enriched_at: { type: Date, default: null },
    /** When the location resolver last went through every source. */
    located_at: { type: Date, default: null },
    /** The address nearby mapping asked Google about, and when to ask again. */
    addressed: { type: new Schema({ text: { type: String, required: true }, due_at: { type: Date, required: true } }, { _id: false }), default: null },
    /** The research that added this one to the CRM; its results call it new. */
    added_job_id: { type: String, default: null },
    /** The source record's updated_at when its summary was last copied here. */
    synced_at: { type: Date, default: null },
  },
  stamps
);
for (const ref of ['partner_id', 'lead_id', 'candidate_id'] as const) {
  // One entity per partner, lead and candidate: two researches running at once cannot make a second.
  entitySchema.index({ entity_type: 1, [ref]: 1 }, { unique: true, partialFilterExpression: { [ref]: { $type: 'string' } } });
}
entitySchema.index({ geo: '2dsphere' });
entitySchema.index({ user_ids: 1 });
entitySchema.index({ entity_type: 1, onboarding_status: 1, name: 1 });

/** One line of a score: research and nearby mapping keep theirs in the same shape. */
export const factorSchema = new Schema(
  {
    factor: { type: String, required: true },
    points: { type: Number, required: true },
    max: { type: Number, required: true },
    /** A reason code the screens translate, with the values it names. */
    reason: { type: String, required: true },
    detail: { type: String, default: '' },
    verified: { type: Boolean, required: true },
  },
  { _id: false }
);

const compatibilitySchema = new Schema(
  {
    score: { type: Number, required: true },
    breakdown: { type: [factorSchema], default: [] },
    rules_version: { type: Number, required: true },
    weights_version: { type: Number, required: true },
    calculated_at: { type: Date, required: true },
  },
  { _id: false }
);

const routeSchema = new Schema(
  { distance_km: { type: Number, required: true }, minutes: { type: Number, required: true }, at: { type: Date, required: true } },
  { _id: false }
);

/**
 * One connection between two entities, stored once: `a_id` is the smaller id,
 * so researching B after A finds the same row. Distance is the same both ways;
 * how well they suit each other is not, so each direction keeps its own score.
 */
const relationSchema = new Schema(
  {
    pair_key: { type: String, required: true, unique: true },
    a_id: { type: String, required: true },
    b_id: { type: String, required: true },
    /** Straight line, from the stored coordinates; null until both places are known. */
    distance_km: { type: Number, default: null },
    /** True when either end is only known to its locality. */
    approximate: { type: Boolean, default: true },
    walking: { type: routeSchema, default: null },
    driving: { type: routeSchema, default: null },
    /** Anchor a looking at b, and anchor b looking at a. */
    a_to_b: { type: compatibilitySchema, default: null },
    b_to_a: { type: compatibilitySchema, default: null },
    matching_topics: { type: [String], default: [] },
    job_ids: { type: [String], default: [] },
  },
  stamps
);
relationSchema.index({ a_id: 1, distance_km: 1 });
relationSchema.index({ b_id: 1, distance_km: 1 });
relationSchema.index({ job_ids: 1 });

const taskSchema = new Schema(
  {
    target: { type: String, enum: STRATEGIC_TYPES, required: true },
    source: { type: String, enum: ['GOOGLE_MAPS', 'INSTAGRAM'], required: true },
    query: { type: String, required: true },
    attempts: { type: Number, default: 0 },
  },
  { _id: false }
);

const count = { type: Number, default: 0 } as const;
const statsSchema = new Schema(
  {
    searches: count,
    from_partners: count,
    from_crm: count,
    discovered: count,
    outside_radius: count,
    unconfirmed_location: count,
    verified: count,
    duplicates: count,
    crm_created: count,
    crm_enriched: count,
    pending: count,
    connections: count,
  },
  { _id: false }
);

const noteSchema = new Schema({ source: { type: String, default: '' }, message: { type: String, default: '' }, at: { type: Date, required: true } }, { _id: false });

const jobSchema = new Schema(
  {
    anchor_id: { type: String, required: true },
    anchor_type: { type: String, enum: STRATEGIC_TYPES, required: true },
    anchor_name: { type: String, default: '' },
    /** The checked request: radius, targets and filters (strategic.config.ts). */
    config: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'], default: 'RUNNING' },
    phase: { type: String, enum: JOB_PHASES, default: 'LOCATE' },
    cursor: { type: Number, default: 0 },
    tasks: { type: [taskSchema], default: [] },
    /** Entity ids the current phase is working through. */
    queue: { type: [String], default: [] },
    background_job_id: { type: String, default: null },
    stats: { type: statsSchema, default: () => ({}) },
    /** Sources that refused or ran dry: shown with the results, never hidden. */
    notes: { type: [noteSchema], default: [] },
    error_message: { type: String, default: '' },
    retries: { type: Number, default: 0 },
    requested_by: { type: actorSchema, default: () => ({}) },
    schedule_id: { type: String, default: null },
    finished_at: { type: Date, default: null },
  },
  stamps
);
// One research at a time per anchor: a double click, or two people, share the run.
jobSchema.index({ anchor_id: 1 }, { name: 'one_running_per_anchor', unique: true, partialFilterExpression: { status: 'RUNNING' } });
jobSchema.index({ anchor_id: 1, created_at: -1 });
jobSchema.index({ 'requested_by.id': 1, status: 1 });

const evidenceSchema = new Schema(
  {
    entity_id: { type: String, required: true },
    field: { type: String, required: true },
    value: { type: String, required: true },
    quote: { type: String, default: '' },
    source_url: { type: String, required: true },
    source_type: { type: String, enum: ['WEB', 'INSTAGRAM', 'GOOGLE_MAPS'], required: true },
    job_id: { type: String, default: null },
    read_at: { type: Date, required: true },
  },
  stamps
);
evidenceSchema.index({ entity_id: 1, field: 1, value: 1, source_url: 1 }, { unique: true });

const scheduleSchema = new Schema(
  {
    anchor_id: { type: String, required: true, unique: true },
    anchor_name: { type: String, default: '' },
    config: { type: Schema.Types.Mixed, required: true },
    every_days: { type: Number, required: true },
    next_run_at: { type: Date, required: true, index: true },
    last_job_id: { type: String, default: null },
    last_error: { type: String, default: '' },
    created_by: { type: actorSchema, required: true },
  },
  stamps
);

const shortlistSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    anchor_id: { type: String, required: true, index: true },
    entity_ids: { type: [String], default: [] },
    note: { type: String, default: '' },
    created_by: { type: actorSchema, default: () => ({}) },
  },
  stamps
);

/**
 * Partners whose onboarding finished, each to be linked to one CRM lead. The
 * unique key is what makes a repeated or concurrent completion harmless.
 * BASELINE rows are partners that were onboarded before this feature: they are
 * known, and deliberately not pushed into the CRM.
 */
const completionSchema = new Schema(
  {
    entity_type: { type: String, enum: STRATEGIC_TYPES, required: true },
    partner_id: { type: String, required: true },
    partner_name: { type: String, default: '' },
    status: { type: String, enum: ['BASELINE', 'PENDING', 'LINKED', 'CREATED', 'REVIEW', 'FAILED'], default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    next_attempt_at: { type: Date, default: () => new Date() },
    lead_id: { type: String, default: null },
    message: { type: String, default: '' },
    completed_at: { type: Date, default: null },
  },
  stamps
);
completionSchema.index({ entity_type: 1, partner_id: 1 }, { unique: true });
completionSchema.index({ status: 1, next_attempt_at: 1 });

const auditSchema = new Schema(
  {
    action: { type: String, required: true, index: true },
    entity_id: { type: String, default: null, index: true },
    detail: { type: String, default: '' },
    actor: { type: actorSchema, required: true },
    via: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
auditSchema.index({ created_at: -1 });

const weight = (value: number) => ({ type: Number, default: value });
const weightsSchema = new Schema(
  {
    category: weight(DEFAULT_WEIGHTS.category),
    proximity: weight(DEFAULT_WEIGHTS.proximity),
    events: weight(DEFAULT_WEIGHTS.events),
    pricing: weight(DEFAULT_WEIGHTS.pricing),
    capacity: weight(DEFAULT_WEIGHTS.capacity),
    contact: weight(DEFAULT_WEIGHTS.contact),
  },
  { _id: false }
);

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    weights: { type: weightsSchema, default: () => ({}) },
    weights_version: { type: Number, default: 1 },
    /** Set once the partners onboarded before this feature were marked BASELINE. */
    baseline_at: { type: Date, default: null },
    updated_by: { type: actorSchema, default: () => ({}) },
  },
  stamps
);

/** Search answers kept for a day, so two researches around one street spend one search. */
const searchCacheSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true },
  created_at: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
});

type Lean<T> = T & { _id: unknown; created_at: Date; updated_at: Date };
/** Read with .lean(), a list of subdocuments is a plain array. */
type PlainLists<T, K extends keyof T, Row> = Omit<T, K> & Record<K, Row[]>;
export type StrategicEvent = InferSchemaType<typeof eventSchema>;
export type StrategicFacts = PlainLists<InferSchemaType<typeof factsSchema>, 'events', StrategicEvent>;
export type StoredCompatibility = PlainLists<InferSchemaType<typeof compatibilitySchema>, 'breakdown', InferSchemaType<typeof factorSchema>>;
export type StrategicEntityDoc = Lean<Omit<InferSchemaType<typeof entitySchema>, 'facts'> & { facts?: StrategicFacts | null }>;
export type StrategicRelationDoc = Lean<Omit<InferSchemaType<typeof relationSchema>, 'a_to_b' | 'b_to_a'> & { a_to_b?: StoredCompatibility | null; b_to_a?: StoredCompatibility | null }>;
export type StrategicJobDoc = Lean<InferSchemaType<typeof jobSchema>>;
export type StrategicEvidenceDoc = Lean<InferSchemaType<typeof evidenceSchema>>;
export type StrategicScheduleDoc = Lean<InferSchemaType<typeof scheduleSchema>>;
export type StrategicShortlistDoc = Lean<InferSchemaType<typeof shortlistSchema>>;
export type StrategicCompletionDoc = Lean<InferSchemaType<typeof completionSchema>>;
export type StrategicSettingsDoc = Lean<InferSchemaType<typeof settingsSchema>>;
export type StrategicPlace = InferSchemaType<typeof placeSchema>;
export type StrategicRoute = InferSchemaType<typeof routeSchema>;
export type StrategicStats = InferSchemaType<typeof statsSchema>;

export const StrategicEntityModel = model('StrategicEntity', entitySchema, 'strategic_entities');
export const StrategicRelationModel = model('StrategicRelation', relationSchema, 'strategic_relations');
export const StrategicJobModel = model('StrategicResearchJob', jobSchema, 'strategic_research_jobs');
export const StrategicEvidenceModel = model('StrategicEvidence', evidenceSchema, 'strategic_evidence');
export const StrategicScheduleModel = model('StrategicSchedule', scheduleSchema, 'strategic_schedules');
export const StrategicShortlistModel = model('StrategicShortlist', shortlistSchema, 'strategic_shortlists');
export const StrategicCompletionModel = model('StrategicCompletion', completionSchema, 'strategic_onboarding_completions');
export const StrategicAuditModel = model('StrategicAudit', auditSchema, 'strategic_audit_logs');
export const StrategicSettingsModel = model('StrategicSettings', settingsSchema, 'strategic_settings');
export const StrategicSearchCacheModel = model('StrategicSearchCache', searchCacheSchema, 'strategic_search_cache');
