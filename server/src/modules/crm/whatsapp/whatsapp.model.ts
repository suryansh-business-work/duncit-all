import { Schema, model, InferSchemaType, Types } from 'mongoose';

/**
 * CRM WhatsApp Lead Generator — Mongo models. The duncit server orchestrates the
 * OpenWA gateway (portals/crm/open-wa-server): it stores the gateway connection
 * config, caches the communities / groups / contacts pulled from OpenWA (so the
 * CRM reads from Mongo first), and materialises a User Lead per imported number.
 *
 * One gateway carries every linked account, and each account is one WaConnection row: the first
 * one's key is 'default', and that row also holds where the gateway is and its (sealed) key. What is
 * extracted is shared, so a person two accounts know is one row that names both in `accounts`.
 */
export const WA_STATUSES = ['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'ERROR'] as const;
export type WaStatus = (typeof WA_STATUSES)[number];
/**
 * The WhatsApp engine an account is linked on. A gateway runs one engine, so each engine is its own
 * gateway (OPENWA_INTERNAL_URL, OPENWA_BAILEYS_INTERNAL_URL). An account stays on the engine it was
 * linked with, because its WhatsApp login lives in that gateway. Accounts linked before this field
 * existed all run whatsapp-web.js, the default.
 */
export const WA_ENGINES = ['whatsapp-web.js', 'baileys'] as const;
export type WaEngine = (typeof WA_ENGINES)[number];
export const DEFAULT_WA_ENGINE: WaEngine = 'whatsapp-web.js';

const connectionSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    /** Where the gateway is, on the first account's row only. */
    base_url: { type: String, default: '' },
    /** The gateway key, sealed (social.tokens.ts), on the first account's row only. */
    api_key: { type: String, default: '' },
    session_id: { type: String, default: 'duncit-crm' },
    /** The engine, and so the gateway, the account is linked on. */
    engine: { type: String, enum: WA_ENGINES, default: DEFAULT_WA_ENGINE },
    status: { type: String, enum: WA_STATUSES, default: 'DISCONNECTED' },
    /** The linked number; null while nothing is linked. */
    phone: { type: String, default: null },
    /** The WhatsApp profile name of the linked account. */
    push_name: { type: String, default: '' },
    last_error: { type: String, default: null },
    connected_at: { type: Date, default: null },
    /** When a QR was last asked for; a QR nobody looks at any more is switched off. */
    qr_seen_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
export type WaConnectionDoc = InferSchemaType<typeof connectionSchema> & { _id: Types.ObjectId };
export const WaConnectionModel = model('WaConnection', connectionSchema);

/** A linked account that can see a community, named by its number. */
const communityAccountSchema = new Schema({ phone: { type: String, default: '' } }, { _id: false });

/** A linked account that is in a group, and whether it is an admin there. */
const groupAccountSchema = new Schema(
  { phone: { type: String, default: '' }, is_admin: { type: Boolean, default: false } },
  { _id: false }
);

/** A linked account that knows a person, and what they are to that account. */
const contactAccountSchema = new Schema(
  {
    phone: { type: String, default: '' },
    is_my_contact: { type: Boolean, default: false },
    is_blocked: { type: Boolean, default: false },
  },
  { _id: false }
);

const communitySchema = new Schema(
  {
    connection_key: { type: String, required: true, default: 'default' },
    community_jid: { type: String, required: true },
    name: { type: String, default: '' },
    groups_count: { type: Number, default: 0 },
    /** Distinct members across the community's groups, from the last extraction. */
    members_count: { type: Number, default: 0 },
    accounts: { type: [communityAccountSchema], default: [] },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
communitySchema.index({ connection_key: 1, community_jid: 1 }, { unique: true });
export type WaCommunityDoc = InferSchemaType<typeof communitySchema> & { _id: Types.ObjectId };
export const WaCommunityModel = model('WaCommunity', communitySchema);

const groupSchema = new Schema(
  {
    connection_key: { type: String, required: true, default: 'default' },
    group_jid: { type: String, required: true },
    name: { type: String, default: '' },
    // Parent community JID (OpenWA `linkedParentJID`); null for standalone groups.
    community_jid: { type: String, default: null, index: true },
    community_name: { type: String, default: '' },
    members_count: { type: Number, default: 0 },
    /** Members whose phone number WhatsApp shares with the linked account. */
    visible_members: { type: Number, default: 0 },
    description: { type: String, default: '' },
    /** Only admins can post. */
    is_announce: { type: Boolean, default: false },
    /** One of the linked accounts is an admin. */
    is_admin: { type: Boolean, default: false },
    accounts: { type: [groupAccountSchema], default: [] },
    group_created_at: { type: Date, default: null },
    synced_at: { type: Date, default: null },
    // Read off the group's name and description by AI; members inherit them.
    ai_city: { type: String, default: '' },
    ai_area: { type: String, default: '' },
    ai_state: { type: String, default: '' },
    ai_topic: { type: String, default: '' },
    ai_tags: { type: [String], default: [] },
    ai_user_type: { type: String, default: '' },
    ai_tagged_at: { type: Date, default: null },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
groupSchema.index({ connection_key: 1, group_jid: 1 }, { unique: true });
groupSchema.index({ connection_key: 1, 'accounts.phone': 1 });
export type WaGroupDoc = InferSchemaType<typeof groupSchema> & { _id: Types.ObjectId };
export const WaGroupModel = model('WaGroup', groupSchema);

const sourceRefSchema = new Schema(
  { jid: { type: String, default: '' }, name: { type: String, default: '' } },
  { _id: false }
);

/** A group a person is in, with the community it belongs to (empty for a standalone group). */
const groupRefSchema = new Schema(
  {
    jid: { type: String, default: '' },
    name: { type: String, default: '' },
    community_name: { type: String, default: '' },
  },
  { _id: false }
);

const memberRefSchema = new Schema(
  {
    jid: { type: String, default: '' },
    name: { type: String, default: '' },
    community_name: { type: String, default: '' },
    is_admin: { type: Boolean, default: false },
  },
  { _id: false }
);

const contactSchema = new Schema(
  {
    connection_key: { type: String, required: true, default: 'default' },
    contact_jid: { type: String, required: true },
    phone: { type: String, default: '', index: true },
    name: { type: String, default: '' },
    push_name: { type: String, default: '' },
    short_name: { type: String, default: '' },
    verified_name: { type: String, default: '' },
    /** Any of the names above, for searching, sorting and the has-name filter. */
    display_name: { type: String, default: '' },
    has_name: { type: Boolean, default: false },
    is_business: { type: Boolean, default: false },
    is_my_contact: { type: Boolean, default: false },
    is_blocked: { type: Boolean, default: false },
    /** WhatsApp hides this member's number (a privacy id); it cannot become a lead until it shows. */
    number_hidden: { type: Boolean, default: false },
    /** ISO country of the number's dial code, e.g. IN. */
    country: { type: String, default: '' },
    groups: { type: [memberRefSchema], default: [] },
    communities: { type: [sourceRefSchema], default: [] },
    groups_count: { type: Number, default: 0 },
    admin_of: { type: Number, default: 0 },
    messages_count: { type: Number, default: 0 },
    last_message_at: { type: Date, default: null },
    last_message_text: { type: String, default: '' },
    /** The account that found this person first. */
    source_account: { type: String, default: '' },
    /** Every linked account that knows this person. */
    accounts: { type: [contactAccountSchema], default: [] },
    is_lead: { type: Boolean, default: false },
    duncit_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    is_duncit_user: { type: Boolean, default: false },
    extracted_at: { type: Date, default: null },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
contactSchema.index({ connection_key: 1, contact_jid: 1 }, { unique: true });
contactSchema.index({ connection_key: 1, 'groups.jid': 1 });
contactSchema.index({ connection_key: 1, 'accounts.phone': 1 });
contactSchema.index({ connection_key: 1, display_name: 1 });
export type WaContactDoc = InferSchemaType<typeof contactSchema> & { _id: Types.ObjectId };
export const WaContactModel = model('WaContact', contactSchema);

/** The WhatsApp account whose leads CRM › Leads › User Leads lists (and the CRM's lead totals count). */
export const WA_LEADS_CONNECTION = 'default';

export const WA_LEAD_STAGES = ['NEW', 'CONTACTED', 'REPLIED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED'] as const;
export type WaLeadStage = (typeof WA_LEAD_STAGES)[number];
export const WA_NUMBER_STATUSES = ['UNKNOWN', 'ON_WHATSAPP', 'NOT_ON_WHATSAPP'] as const;
export type WaNumberStatus = (typeof WA_NUMBER_STATUSES)[number];

const userLeadSchema = new Schema(
  {
    connection_key: { type: String, required: true, default: 'default' },
    phone: { type: String, required: true, index: true },
    name: { type: String, default: '' },
    contact_jid: { type: String, default: '' },
    // Provenance — which WhatsApp account/community/group(s) this number came from.
    source_account: { type: String, default: '' },
    source_communities: { type: [sourceRefSchema], default: [] },
    source_groups: { type: [groupRefSchema], default: [] },
    imported_at: { type: Date, default: Date.now },
    push_name: { type: String, default: '' },
    is_business: { type: Boolean, default: false },
    is_my_contact: { type: Boolean, default: false },
    /** Admin of at least one of the groups it came from. */
    is_group_admin: { type: Boolean, default: false },
    country: { type: String, default: '' },
    city: { type: String, default: '' },
    area: { type: String, default: '' },
    state: { type: String, default: '' },
    /** Who this person is (Resident, Student, Host…), set by AI or by hand. */
    user_type: { type: String, default: '' },
    language: { type: String, default: '' },
    tags: { type: [String], default: [] },
    ai_tags: { type: [String], default: [] },
    ai_summary: { type: String, default: '' },
    ai_confidence: { type: Number, default: 0 },
    ai_tagged_at: { type: Date, default: null },
    stage: { type: String, enum: WA_LEAD_STAGES, default: 'NEW' },
    notes: { type: String, default: '' },
    list_ids: { type: [Schema.Types.ObjectId], default: [] },
    do_not_campaign: { type: Boolean, default: false },
    do_not_campaign_reason: { type: String, default: '' },
    do_not_campaign_at: { type: Date, default: null },
    do_not_campaign_by: { type: String, default: '' },
    /** Set when the person asked to stop by message; only they set it, never a form. */
    opted_out_at: { type: Date, default: null },
    number_status: { type: String, enum: WA_NUMBER_STATUSES, default: 'UNKNOWN' },
    number_checked_at: { type: Date, default: null },
    is_duncit_user: { type: Boolean, default: false },
    duncit_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    messages_sent: { type: Number, default: 0 },
    messages_received: { type: Number, default: 0 },
    group_messages: { type: Number, default: 0 },
    last_sent_at: { type: Date, default: null },
    last_received_at: { type: Date, default: null },
    last_message_at: { type: Date, default: null },
    last_message_text: { type: String, default: '' },
    has_replied: { type: Boolean, default: false },
    raw: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
userLeadSchema.index({ connection_key: 1, phone: 1 }, { unique: true });
userLeadSchema.index({ connection_key: 1, imported_at: -1 });
userLeadSchema.index({ connection_key: 1, city: 1 });
userLeadSchema.index({ connection_key: 1, tags: 1 });
userLeadSchema.index({ connection_key: 1, list_ids: 1 });
userLeadSchema.index({ connection_key: 1, 'source_groups.jid': 1 });
export type WaUserLeadDoc = InferSchemaType<typeof userLeadSchema> & { _id: Types.ObjectId };
export const WaUserLeadModel = model('WaUserLead', userLeadSchema);

export const WA_JOB_STATUSES = ['RUNNING', 'DONE', 'FAILED', 'CANCELLED'] as const;
export type WaJobStatus = (typeof WA_JOB_STATUSES)[number];

/**
 * Background data-extraction job. Started by the CRM, it pulls communities /
 * groups / contacts from the gateway and materialises leads, tracking live
 * progress + a quality breakdown (valid / invalid / duplicate) the UI polls.
 */
const extractionJobSchema = new Schema(
  {
    connection_key: { type: String, required: true, default: 'default', index: true },
    status: { type: String, enum: WA_JOB_STATUSES, default: 'RUNNING' },
    phase: { type: String, default: 'starting' },
    total: { type: Number, default: 0 },
    processed: { type: Number, default: 0 },
    valid: { type: Number, default: 0 },
    invalid: { type: Number, default: 0 },
    duplicates: { type: Number, default: 0 },
    communities: { type: Number, default: 0 },
    groups: { type: Number, default: 0 },
    leads_created: { type: Number, default: 0 },
    members: { type: Number, default: 0 },
    hidden: { type: Number, default: 0 },
    named: { type: Number, default: 0 },
    already_leads: { type: Number, default: 0 },
    duncit_users: { type: Number, default: 0 },
    read_messages: { type: Boolean, default: false },
    /** The account this run reads; null reads every connected one. */
    account_key: { type: String, default: null },
    /** The account being read now, and how many of the run's accounts are read. */
    account_phone: { type: String, default: '' },
    accounts_total: { type: Number, default: 1 },
    accounts_done: { type: Number, default: 0 },
    error: { type: String, default: null },
    started_at: { type: Date, default: Date.now },
    finished_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
export type WaExtractionJobDoc = InferSchemaType<typeof extractionJobSchema> & { _id: Types.ObjectId };
export const WaExtractionJobModel = model('WaExtractionJob', extractionJobSchema);
