import { Schema, model, type Model } from 'mongoose';
import { WX_DEVICES, WX_KINDS, WX_SITES, WX_STAT_KINDS, type WxDevice, type WxKind, type WxSite, type WxStatKind, type WxState } from './wx.types';
import type { LiveWindow } from './wx.schedule';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

const liveWindowSchema = new Schema({ starts_at: { type: Date, required: true }, ends_at: { type: Date, default: null } }, { _id: false });

/**
 * What a campaign and an occasion both are as a record: a working copy and a
 * live copy of the same content, a version that grows with every save, and the
 * windows the live copy shows in. They live in two collections.
 */
export interface WxRecord<C> {
  _id: unknown;
  /** Copied from the working content for the list's search and filters. */
  name: string;
  description: string;
  sites: WxSite[];
  component_types: string[];
  /** A campaign's objective, or an occasion's type. */
  subject: string;
  content: C;
  live: C | null;
  state: WxState;
  enabled: boolean;
  version: number;
  live_version: number | null;
  live_windows: LiveWindow[];
  /** The landing address of the live copy, so no two live pages share one. */
  live_slug: string;
  client_key: string | null;
  created_by: string;
  updated_by: string;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/** The content is checked by the module before it is stored, so Mongo keeps it as it is. */
const recordFields = {
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: '', maxlength: 500 },
  sites: { type: [String], enum: WX_SITES, default: [] },
  component_types: { type: [String], default: [] },
  subject: { type: String, default: '' },
  content: { type: Schema.Types.Mixed, required: true },
  live: { type: Schema.Types.Mixed, default: null },
  state: { type: String, enum: ['DRAFT', 'LIVE', 'PAUSED', 'ARCHIVED'], default: 'DRAFT' },
  enabled: { type: Boolean, default: true },
  version: { type: Number, default: 1 },
  live_version: { type: Number, default: null },
  live_windows: { type: [liveWindowSchema], default: [] },
  live_slug: { type: String, default: '' },
  client_key: { type: String, default: null },
  created_by: { type: String, required: true },
  updated_by: { type: String, required: true },
  published_at: { type: Date, default: null },
} as const;

/** One system's own collection, with the indexes both need: the live set, the list, and the retry key. */
export function recordModel<C>(name: string, collection: string): Model<WxRecord<C>> {
  const schema = new Schema(recordFields, { timestamps, minimize: false });
  schema.index({ state: 1, 'live_windows.starts_at': 1 });
  schema.index({ updated_at: -1 });
  schema.index({ created_by: 1, client_key: 1 }, { unique: true, partialFilterExpression: { client_key: { $type: 'string' } } });
  // The content is a mixed field to Mongo, so its type is stated here.
  return model(name, schema, collection) as unknown as Model<WxRecord<C>>;
}

// ---- Versions

export interface WxVersionDoc {
  kind: WxKind;
  entity_id: string;
  version: number;
  name: string;
  content: Record<string, unknown>;
  note: string;
  published: boolean;
  saved_by: string;
  saved_at: Date;
}

const versionSchema = new Schema<WxVersionDoc>(
  {
    kind: { type: String, enum: WX_KINDS, required: true },
    entity_id: { type: String, required: true },
    version: { type: Number, required: true },
    name: { type: String, default: '' },
    content: { type: Schema.Types.Mixed, required: true },
    note: { type: String, default: '' },
    published: { type: Boolean, default: false },
    saved_by: { type: String, required: true },
    saved_at: { type: Date, default: Date.now },
  },
  { minimize: false }
);
versionSchema.index({ entity_id: 1, version: -1 }, { unique: true });

export const WxVersionModel = model<WxVersionDoc>('WebsiteExperienceVersion', versionSchema, 'website_experience_versions');

// ---- Activity log

export interface WxLogDoc {
  _id: unknown;
  kind: WxKind;
  entity_id: string;
  entity_name: string;
  action: string;
  actor_id: string;
  actor_name: string;
  source: 'PORTAL' | 'MCP';
  sites: WxSite[];
  status: string | null;
  version: number | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: Date;
}

const logSchema = new Schema<WxLogDoc>(
  {
    kind: { type: String, enum: WX_KINDS, required: true },
    entity_id: { type: String, required: true },
    entity_name: { type: String, default: '' },
    action: { type: String, required: true },
    actor_id: { type: String, required: true },
    actor_name: { type: String, default: '' },
    source: { type: String, enum: ['PORTAL', 'MCP'], required: true },
    sites: { type: [String], default: [] },
    status: { type: String, default: null },
    version: { type: Number, default: null },
    before: { type: Schema.Types.Mixed, default: {} },
    after: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);
logSchema.index({ kind: 1, created_at: -1 });
logSchema.index({ entity_id: 1, created_at: -1 });

export const WxLogModel = model<WxLogDoc>('WebsiteExperienceLog', logSchema, 'website_experience_logs');

// ---- Settings

export interface WxSwitchDoc {
  enabled: boolean;
  reason: string;
  changed_by: string;
  changed_at: Date | null;
}

export interface WxSettingsDoc {
  singleton_key: string;
  campaigns: WxSwitchDoc;
  occasions: WxSwitchDoc;
  cooldown_seconds: number;
  max_intrusive: number;
  updated_at: Date | null;
}

const switchFields = {
  enabled: { type: Boolean, default: true },
  reason: { type: String, default: '' },
  changed_by: { type: String, default: '' },
  changed_at: { type: Date, default: null },
} as const;

const settingsSchema = new Schema<WxSettingsDoc>(
  {
    singleton_key: { type: String, required: true, unique: true },
    campaigns: { type: new Schema(switchFields, { _id: false }), default: () => ({}) },
    occasions: { type: new Schema(switchFields, { _id: false }), default: () => ({}) },
    cooldown_seconds: { type: Number, default: 30 },
    max_intrusive: { type: Number, default: 2 },
  },
  { timestamps: { createdAt: false, updatedAt: 'updated_at' } }
);

export const WxSettingsModel = model<WxSettingsDoc>('WebsiteExperienceSettings', settingsSchema, 'website_experience_settings');

// ---- Figures: counters only, nothing about a visitor.

export const WX_COUNTERS = ['eligible', 'impressions', 'unique_impressions', 'clicks', 'cta_clicks', 'dismissals', 'interactions', 'submissions', 'conversions', 'render_errors'] as const;
export type WxCounter = (typeof WX_COUNTERS)[number];

export type WxStatDoc = {
  kind: WxStatKind;
  entity_id: string;
  component_id: string;
  variant: string;
  site: WxSite;
  page: string;
  device: WxDevice;
  /** yyyy-mm-dd on the application's clock. */
  day: string;
} & Record<WxCounter, number>;

const statSchema = new Schema<WxStatDoc>({
  kind: { type: String, enum: WX_STAT_KINDS, required: true },
  entity_id: { type: String, required: true },
  component_id: { type: String, required: true },
  variant: { type: String, default: '' },
  site: { type: String, enum: WX_SITES, required: true },
  page: { type: String, required: true },
  device: { type: String, enum: WX_DEVICES, required: true },
  day: { type: String, required: true },
  ...Object.fromEntries(WX_COUNTERS.map((counter) => [counter, { type: Number, default: 0 }])),
});
statSchema.index({ kind: 1, entity_id: 1, day: 1, site: 1, page: 1, device: 1, component_id: 1, variant: 1 }, { unique: true });
statSchema.index({ kind: 1, day: 1 });

export const WxStatModel = model<WxStatDoc>('WebsiteExperienceStat', statSchema, 'website_experience_stats');

/** Batches already counted, kept long enough for a retry; a batch id sent twice counts once. */
const batchSchema = new Schema({ batch_id: { type: String, required: true, unique: true }, at: { type: Date, default: Date.now, expires: 60 * 60 * 24 } });
export const WxBatchModel = model('WebsiteExperienceBatch', batchSchema, 'website_experience_batches');

// ---- Health: what each website last reported.

export interface WxHealthDoc {
  site: WxSite;
  slots: Map<string, Date>;
  day: string;
  loads: number;
  render_errors: number;
  last_error: string;
  last_error_at: Date | null;
}

const healthSchema = new Schema<WxHealthDoc>({
  site: { type: String, enum: WX_SITES, required: true, unique: true },
  slots: { type: Map, of: Date, default: () => new Map() },
  day: { type: String, default: '' },
  loads: { type: Number, default: 0 },
  render_errors: { type: Number, default: 0 },
  last_error: { type: String, default: '' },
  last_error_at: { type: Date, default: null },
});

export const WxHealthModel = model<WxHealthDoc>('WebsiteExperienceHealth', healthSchema, 'website_experience_health');
