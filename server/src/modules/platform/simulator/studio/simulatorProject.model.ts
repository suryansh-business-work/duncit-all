import { Schema, model, type Document } from 'mongoose';

export const PROJECT_ASSET_KINDS = ['VOICE', 'MUSIC', 'IMAGE'] as const;
export type ProjectAssetKind = (typeof PROJECT_ASSET_KINDS)[number];

export const PROJECT_ASSET_SOURCES = ['NARRATION', 'VOICE_NOTE', 'UPLOAD'] as const;
export type ProjectAssetSource = (typeof PROJECT_ASSET_SOURCES)[number];

/** A sound or a picture laid over the recordings. Always kept apart from them. */
export interface ProjectAsset {
  id: string;
  kind: ProjectAssetKind;
  source: ProjectAssetSource;
  name: string;
  /** In the simulator's private store. */
  file_id: string;
  duration_ms: number;
  /** What a narration says, and in which language. */
  text: string;
  language: string;
  created_at: Date;
}

/** One video being made from one or more recordings. */
export interface ISimulatorProject extends Document {
  name: string;
  owner_id: string;
  shared: boolean;
  recording_ids: string[];
  scenario_id: string;
  assets: ProjectAsset[];
  timeline: unknown;
  /** Grows with every save; a save made from an older one is refused. */
  revision: number;
  script: { title: string; description: string; caption: string; language: string; lines: { at_ms: number; text: string }[] };
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '' };

const simulatorProjectSchema = new Schema<ISimulatorProject>(
  {
    name: { type: String, required: true, trim: true },
    owner_id: { type: String, required: true },
    shared: { type: Boolean, default: false },
    recording_ids: { type: [String], default: [] },
    scenario_id: text,
    assets: {
      type: [
        {
          id: String,
          kind: { type: String, enum: PROJECT_ASSET_KINDS },
          source: { type: String, enum: PROJECT_ASSET_SOURCES },
          name: String,
          file_id: String,
          duration_ms: Number,
          text: String,
          language: String,
          created_at: Date,
          _id: false,
        },
      ],
      default: [],
    },
    timeline: { type: Schema.Types.Mixed, default: {} },
    revision: { type: Number, default: 1 },
    script: {
      title: text,
      description: text,
      caption: text,
      language: text,
      lines: { type: [{ at_ms: Number, text: String, _id: false }], default: [] },
    },
    updated_by_id: text,
  },
  { collection: 'simulator_projects', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorProjectSchema.index({ owner_id: 1, updated_at: -1 });
simulatorProjectSchema.index({ recording_ids: 1 });

export const SimulatorProjectModel = model<ISimulatorProject>('SimulatorProject', simulatorProjectSchema);

/** What a timeline was at each save, so any of them can be put back. */
export interface ISimulatorProjectVersion extends Document {
  project_id: string;
  revision: number;
  timeline: unknown;
  note: string;
  saved_by_id: string;
  created_at: Date;
}

const simulatorProjectVersionSchema = new Schema<ISimulatorProjectVersion>(
  {
    project_id: { type: String, required: true },
    revision: { type: Number, required: true },
    timeline: { type: Schema.Types.Mixed, default: {} },
    note: text,
    saved_by_id: text,
  },
  { collection: 'simulator_project_versions', timestamps: { createdAt: 'created_at', updatedAt: false } }
);
simulatorProjectVersionSchema.index({ project_id: 1, revision: -1 }, { unique: true });

export const SimulatorProjectVersionModel = model<ISimulatorProjectVersion>('SimulatorProjectVersion', simulatorProjectVersionSchema);
