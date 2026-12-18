import { Schema, model, Types, InferSchemaType } from 'mongoose';
import { PRIORITIES, ACTIVITY_TYPES } from './crm.constants';
import { indexOnboardedPartner, onboardedPartnerField } from './crm.onboardedPartner';

export const contactSchema = new Schema(
  {
    name: { type: String, trim: true, default: '' },
    role: { type: String, trim: true, default: '' },
    mobile_number: { type: String, trim: true, default: '' },
    whatsapp_number: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
  },
  { _id: false }
);

/**
 * A social profile beyond the lead's main Instagram link — a name the operator
 * chose ("YouTube", "Facebook page", "Linktree") and its URL. Every lead kind
 * carries the list; empty by default, so existing rows need no migration.
 */
export const socialLinkSchema = new Schema(
  {
    name: { type: String, trim: true, default: '' },
    url: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const geoPointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    // GeoJSON order: longitude, latitude.
    coordinates: { type: [Number], required: true },
  },
  { _id: false }
);

/**
 * Where a lead sits on the map, for the Nearby leads search. Never typed by
 * anyone: leadGeo places the lead from its map link, area or city the first
 * time a search needs it, and an edit to those fields clears it again.
 * Absent on existing rows, so no migration is needed.
 */
export const leadGeoFields = {
  geo: { type: geoPointSchema, default: undefined },
  geo_precision: { type: String, enum: ['PIN', 'AREA', 'CITY'], default: undefined },
  geo_checked_at: { type: Date, default: undefined },
};

/**
 * The lead's Lead Quality Score, as the listings sort and filter on it. Written
 * only by leadQuality.service (the breakdown and evidence live in
 * CrmLeadQuality); absent until a lead is first scored, so no migration.
 */
const qualitySummarySchema = new Schema(
  {
    score: { type: Number, required: true },
    classification: { type: String, default: '' },
    classification_label: { type: String, default: '' },
    tone: { type: String, default: 'error' },
    qualification: { type: String, default: 'PENDING_VERIFICATION' },
    verification: { type: String, default: 'PENDING' },
    failed_gates: { type: Number, default: 0 },
    pending_gates: { type: Number, default: 0 },
    pending_items: { type: Number, default: 0 },
    config_version: { type: Number, default: null },
    scored_at: { type: Date, default: null },
  },
  { _id: false }
);

export const leadQualityFields = {
  quality: { type: qualitySummarySchema, default: undefined },
};

export const serviceOfferedSchema = new Schema(
  {
    // Catalogue value or "Other". When "Other", `custom_name` carries the
    // free-text label so dashboard aggregations can still group by display
    // name without exploding the catalogue.
    service: { type: String, trim: true, default: '' },
    custom_name: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

export const activitySchema = new Schema(
  {
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    summary: { type: String, trim: true, default: '' },
    status: { type: String, trim: true, default: '' },
    target: { type: String, trim: true, default: '' },
    // Manual NOTE entries store the user's WYSIWYG payload as HTML; we also
    // persist a plaintext fallback so server-side search / dashboards don't
    // need to parse markup. Both default empty so existing EMAIL/CALL rows
    // stay backward-compatible.
    body_html: { type: String, default: '' },
    body_text: { type: String, default: '' },
    // Manual logs only. log_id addresses a log for edit/delete (logs written
    // before it existed are addressed by position, see manualLog.view.ts);
    // mention_user_ids are the CRM users its HTML @mentions. A deleted log
    // keeps its row (deleted_at/by) so the history shows it was deleted.
    log_id: { type: String, default: undefined },
    mention_user_ids: { type: [String], default: undefined },
    created_by: { type: String, default: null },
    created_at: { type: Date, default: Date.now },
    updated_by: { type: String, default: undefined },
    updated_at: { type: Date, default: undefined },
    deleted_by: { type: String, default: undefined },
    deleted_at: { type: Date, default: undefined },
  },
  { _id: false }
);

const venueLeadSchema = new Schema(
  {
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    sub_category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    venue_name: { type: String, required: true, trim: true },
    venue_types: { type: [String], default: [] },
    venue_type_other: { type: String, default: '' },
    venue_description: { type: String, trim: true, default: '' },
    capacity_min: { type: Number, default: null },
    capacity_max: { type: Number, default: null },
    space_type: { type: String, default: '' },

    city: { type: String, required: true, trim: true, index: true },
    area: { type: String, trim: true, default: '' },
    full_address: { type: String, required: true, trim: true },
    landmark: { type: String, trim: true, default: '' },
    map_link: { type: String, trim: true, default: '' },

    contacts: { type: [contactSchema], default: [] },
    event_suitability: { type: [String], default: [] },

    available_days: { type: [String], default: [] },
    available_time_slots: { type: String, trim: true, default: '' },
    booking_notice: { type: String, default: '' },

    pricing_models: { type: [String], default: [] },
    expected_charges: { type: Number, default: null },
    security_deposit: { type: Number, default: null },
    gst_applicable: { type: Boolean, default: false },
    invoice_available: { type: Boolean, default: false },

    amenities: { type: [String], default: [] },
    photos: { type: [String], default: [] },
    videos: { type: [String], default: [] },
    brochure_url: { type: String, trim: true, default: '' },

    website: { type: String, trim: true, default: '' },
    services_offered: { type: [serviceOfferedSchema], default: [] },
    instagram_link: { type: String, trim: true, default: '' },
    social_links: { type: [socialLinkSchema], default: [] },

    // Optional one-to-many link to host leads who own / host events at
    // this venue. Used by the new "Linked Hosts" tab on the venue detail
    // page. Stays empty by default; no migration needed for existing rows.
    linked_host_ids: { type: [{ type: Schema.Types.ObjectId, ref: 'HostLead' }], default: [] },

    // Free-text tags / labels — rendered as chips on detail, free-text
    // autocomplete on edit. Defaults to empty array so existing rows stay
    // valid without a migration.
    tags: { type: [String], default: [] },
    // ImageKit URL for the venue's logo. Optional.
    logo_url: { type: String, trim: true, default: '' },
    // Free-form key/value bag for admin-defined dynamic fields. Mongoose's
    // Mixed lets us store any JSON the CrmDynamicField module surfaces.
    dynamic_values: { type: Schema.Types.Mixed, default: () => ({}) },

    lead_source: { type: String, default: '' },
    assigned_to: { type: String, trim: true, default: '' },
    // The CRM team member (users._id) behind assigned_to; null for unassigned or legacy free text.
    assigned_user_id: { type: String, default: null, index: true },
    lead_status: { type: String, default: 'New', index: true }, // a stage name, checked against crm_lead_stages by the services
    priority: { type: String, enum: PRIORITIES, default: 'Medium', index: true },
    next_follow_up_date: { type: Date, default: null },
    remarks: { type: String, trim: true, default: '' },
    activity_log: { type: [activitySchema], default: [] },
    ...leadGeoFields,
    ...onboardedPartnerField,
    ...leadQualityFields,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const hostLeadSchema = new Schema(
  {
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    sub_category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    host_name: { type: String, required: true, trim: true },
    host_type: { type: String, default: '' },
    organization_name: { type: String, trim: true, default: '' },

    city: { type: String, trim: true, default: '', index: true },
    area: { type: String, trim: true, default: '' },
    contacts: { type: [contactSchema], default: [] },

    interests: { type: [String], default: [] },
    expected_audience_size: { type: String, default: '' },
    frequency: { type: String, default: '' },

    budget_range: { type: String, trim: true, default: '' },
    revenue_models: { type: [String], default: [] },
    need_venue: { type: Boolean, default: false },
    need_vendor: { type: Boolean, default: false },

    preferred_event_date: { type: Date, default: null },
    preferred_day: { type: String, default: '' },
    preferred_time_slot: { type: String, trim: true, default: '' },

    website: { type: String, trim: true, default: '' },
    services_offered: { type: [serviceOfferedSchema], default: [] },
    social_links: { type: [socialLinkSchema], default: [] },

    instagram_link: { type: String, trim: true, default: '' },
    community_link: { type: String, trim: true, default: '' },
    community_size: { type: Number, default: null },
    previous_events_hosted: { type: Boolean, default: false },
    past_attendees: { type: Number, default: null },
    host_intent_scores: { type: [String], default: [] },

    tags: { type: [String], default: [] },
    profile_photo_url: { type: String, trim: true, default: '' },
    dynamic_values: { type: Schema.Types.Mixed, default: () => ({}) },

    lead_source: { type: String, default: '' },
    assigned_to: { type: String, trim: true, default: '' },
    // The CRM team member (users._id) behind assigned_to; null for unassigned or legacy free text.
    assigned_user_id: { type: String, default: null, index: true },
    lead_status: { type: String, default: 'New', index: true }, // a stage name, checked against crm_lead_stages by the services
    priority: { type: String, enum: PRIORITIES, default: 'Medium', index: true },
    next_follow_up_date: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
    activity_log: { type: [activitySchema], default: [] },
    ...leadGeoFields,
    ...onboardedPartnerField,
    ...leadQualityFields,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// E-commerce / seller lead — mirrors the host lead with product-selling fields
// instead of event-hosting ones. Fed by the "By Listing your Product" onboarding
// gate (ECOMM kind) and worked from the CRM Ecomm Leads pages.
const ecommLeadSchema = new Schema(
  {
    super_category_id: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    sub_category_ids: { type: [Schema.Types.ObjectId], ref: 'Category', default: [], index: true },
    seller_name: { type: String, required: true, trim: true },
    brand_name: { type: String, trim: true, default: '' },
    business_type: { type: String, default: '' },

    city: { type: String, trim: true, default: '', index: true },
    area: { type: String, trim: true, default: '' },
    contacts: { type: [contactSchema], default: [] },

    product_categories: { type: [String], default: [] },
    catalog_size: { type: String, default: '' },
    price_range: { type: String, trim: true, default: '' },
    fulfilment_mode: { type: String, default: '' },
    monthly_orders: { type: String, default: '' },

    gst_number: { type: String, trim: true, default: '' },
    gst_applicable: { type: Boolean, default: false },

    website: { type: String, trim: true, default: '' },
    instagram_link: { type: String, trim: true, default: '' },
    marketplace_links: { type: [String], default: [] },
    services_offered: { type: [serviceOfferedSchema], default: [] },
    social_links: { type: [socialLinkSchema], default: [] },

    tags: { type: [String], default: [] },
    profile_photo_url: { type: String, trim: true, default: '' },
    dynamic_values: { type: Schema.Types.Mixed, default: () => ({}) },

    lead_source: { type: String, default: '' },
    assigned_to: { type: String, trim: true, default: '' },
    // The CRM team member (users._id) behind assigned_to; null for unassigned or legacy free text.
    assigned_user_id: { type: String, default: null, index: true },
    lead_status: { type: String, default: 'New', index: true }, // a stage name, checked against crm_lead_stages by the services
    priority: { type: String, enum: PRIORITIES, default: 'Medium', index: true },
    next_follow_up_date: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
    activity_log: { type: [activitySchema], default: [] },
    ...leadGeoFields,
    ...leadQualityFields,
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Catalogue of services offered, managed via the CRM admin UI. Replaces the
// hard-coded SERVICES_OFFERED constant. There are separate catalogues — one for
// each lead kind's dropdown — keyed by `kind`. A `name` can collide across kinds
// (e.g. both could offer "Catering"), so the unique index is compound on
// `(kind, name)`.
const crmServiceCatalogSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['VENUE', 'HOST', 'ECOMM'], default: 'VENUE', index: true },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

crmServiceCatalogSchema.index({ kind: 1, name: 1 }, { unique: true });

/**
 * Admin-defined dynamic fields. A single definition can apply to venue
 * leads, host leads, or both — letting the team add bespoke fields like
 * "Vendor GST status" without a code change. Field values live on each
 * lead's `dynamic_values` map, keyed by `name`.
 */
const crmDynamicFieldSchema = new Schema(
  {
    // Programmatic key used as the object property on the lead's
    // dynamic_values map. Lowercase + underscores recommended.
    name: { type: String, required: true, trim: true, lowercase: true },
    // Human-friendly label shown on forms / detail pages.
    label: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['text', 'textarea', 'number', 'boolean', 'date', 'select'],
      default: 'text',
    },
    // For `select` kind only. Stored as `{ value, label }` objects. Legacy
    // rows that stored plain strings are normalised to objects on read
    // (see `pubDynamicField`), so no data migration is required.
    options: { type: [Schema.Types.Mixed], default: [] },
    // When true a `select` field accepts multiple values (stored as an array
    // on the lead's dynamic_values map); otherwise a single value.
    multi: { type: Boolean, default: false },
    // Optional UX copy shown on the rendered input.
    placeholder: { type: String, trim: true, default: '' },
    default_value: { type: String, trim: true, default: '' },
    hint: { type: String, trim: true, default: '' },
    applies_to_venue: { type: Boolean, default: true },
    applies_to_host: { type: Boolean, default: true },
    // Opt-in (unlike venue/host): existing fields predate ecomm leads.
    applies_to_ecomm: { type: Boolean, default: false },
    // Opt-in for the same reason: existing fields predate creator / community leads.
    applies_to_creator: { type: Boolean, default: false },
    applies_to_community: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

crmDynamicFieldSchema.index({ name: 1 }, { unique: true });

export type VenueLeadDoc = InferSchemaType<typeof venueLeadSchema> & { _id: any };
export type HostLeadDoc = InferSchemaType<typeof hostLeadSchema> & { _id: any };
export type EcommLeadDoc = InferSchemaType<typeof ecommLeadSchema> & { _id: any };
export type CrmServiceCatalogDoc = InferSchemaType<typeof crmServiceCatalogSchema> & { _id: Types.ObjectId };
export type CrmDynamicFieldDoc = InferSchemaType<typeof crmDynamicFieldSchema> & { _id: Types.ObjectId };
// Nearby leads: $geoNear reads the lead point through this index.
for (const schema of [venueLeadSchema, hostLeadSchema, ecommLeadSchema]) schema.index({ geo: '2dsphere' });
// Lead Quality Score: the listings sort by score across the whole collection.
for (const schema of [venueLeadSchema, hostLeadSchema, ecommLeadSchema]) schema.index({ 'quality.score': -1 });
// Your recent activity (CRM home): the manual logs one person wrote, edited or deleted.
for (const schema of [venueLeadSchema, hostLeadSchema, ecommLeadSchema]) schema.index({ 'activity_log.created_by': 1 });
for (const schema of [venueLeadSchema, hostLeadSchema]) indexOnboardedPartner(schema as unknown as Schema);

export const VenueLeadModel = model('VenueLead', venueLeadSchema);
export const HostLeadModel = model('HostLead', hostLeadSchema);
export const EcommLeadModel = model('EcommLead', ecommLeadSchema);
export const CrmServiceCatalogModel = model('CrmServiceCatalog', crmServiceCatalogSchema);
export const CrmDynamicFieldModel = model('CrmDynamicField', crmDynamicFieldSchema);
