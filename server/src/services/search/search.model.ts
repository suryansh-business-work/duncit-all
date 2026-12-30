import { Schema, model } from 'mongoose';

export type SearchMode = 'OPENSEARCH' | 'MONGO';
export type SearchIndexStatus = 'BUILDING' | 'READY' | 'FAILED';

/** One entity's index: which concrete index answers, which one is being built, and the one to go back to. */
export interface ISearchIndex {
  /** The Mongoose model name. */
  _id: string;
  status: SearchIndexStatus;
  signature: string;
  live: string | null;
  previous: string | null;
  building: string | null;
  /** The last record a build in progress indexed, so a restart carries on from there. */
  resume_after: unknown;
  indexed: number;
  stored: number;
  built_at: Date | null;
  checked_at: Date | null;
  rebuild_requested: boolean;
  rollback_requested: boolean;
  last_error: string | null;
}

export const SearchIndexModel = model<ISearchIndex>(
  'SearchIndex',
  new Schema<ISearchIndex>(
    {
      _id: { type: String, required: true },
      status: { type: String, enum: ['BUILDING', 'READY', 'FAILED'], required: true },
      signature: { type: String, default: '' },
      live: { type: String, default: null },
      previous: { type: String, default: null },
      building: { type: String, default: null },
      resume_after: { type: Schema.Types.Mixed, default: null },
      indexed: { type: Number, default: 0 },
      stored: { type: Number, default: 0 },
      built_at: { type: Date, default: null },
      checked_at: { type: Date, default: null },
      rebuild_requested: { type: Boolean, default: false },
      rollback_requested: { type: Boolean, default: false },
      last_error: { type: String, default: null },
    },
    { collection: 'search_indexes', versionKey: false }
  )
);

/** The single settings row. */
export interface ISearchSettings {
  _id: string;
  mode: SearchMode;
  /** Words that mean the same, one group per row. */
  synonyms: string[][];
  /** Where the change stream got to; everything before it is indexed. */
  resume_token: unknown;
  synced_at: Date | null;
}

export const SEARCH_SETTINGS_ID = 'default';

export const SearchSettingsModel = model<ISearchSettings>(
  'SearchSettings',
  new Schema<ISearchSettings>(
    {
      _id: { type: String, required: true },
      mode: { type: String, enum: ['OPENSEARCH', 'MONGO'], default: 'OPENSEARCH' },
      synonyms: { type: [[String]], default: [] },
      resume_token: { type: Schema.Types.Mixed, default: null },
      synced_at: { type: Date, default: null },
    },
    { collection: 'search_settings', versionKey: false }
  )
);

/** A record OpenSearch refused. Replayed from MongoDB with a growing delay, then left for a person. */
export interface ISearchFailure {
  entity: string;
  record_id: unknown;
  error: string;
  attempts: number;
  next_attempt_at: Date;
}

const failureSchema = new Schema<ISearchFailure>(
  {
    entity: { type: String, required: true },
    record_id: { type: Schema.Types.Mixed, required: true },
    error: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    next_attempt_at: { type: Date, required: true },
  },
  { collection: 'search_failures', versionKey: false }
);
failureSchema.index({ entity: 1, record_id: 1 }, { unique: true });
failureSchema.index({ next_attempt_at: 1 });

export const SearchFailureModel = model<ISearchFailure>('SearchFailure', failureSchema);
