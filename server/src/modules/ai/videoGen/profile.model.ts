import mongoose, { Schema, type Document } from 'mongoose';
import { MODEL_FOLDERS, WORKFLOW_FAMILIES, type ModelFolder, type VideoAspect, type VideoQuality, type WorkflowFamily } from './videoGen.types';

/**
 * One local model the marketer's ComfyUI can render with: the files it needs,
 * the cards it fits, and the limits a clip is planned inside. Kept in the
 * database so a manager can correct a limit or switch a model off without a
 * release; the shipped ones are seeded create-only (`profile.seed.ts`).
 */

export type FrameSize = readonly [width: number, height: number];
export type FrameSizes = Record<VideoAspect, Record<VideoQuality, FrameSize>>;

export interface ProfileFile {
  folder: ModelFolder;
  name: string;
  /** Where it is downloaded from; '' when its publisher only lists a page. */
  url: string;
  size_gb: number;
}

export interface VideoProfileFields {
  key: string;
  label: string;
  family: WorkflowFamily;
  enabled: boolean;
  /** Lower comes first when several models fit a card. */
  rank: number;
  min_vram_mb: number;
  min_ram_mb: number;
  audio: boolean;
  fps: number;
  /** A clip is `offset + step × n` frames long — every video model has such a rule. */
  frame_step: number;
  frame_offset: number;
  max_frames: number;
  steps: Record<VideoQuality, number>;
  cfg: number;
  shift: number;
  sizes: FrameSizes;
  files: ProfileFile[];
  /** A ComfyUI node pack the graph needs beyond ComfyUI itself; '' for none. */
  custom_nodes: string;
  licence: string;
  licence_url: string;
  notes: string;
}

export type IVideoProfile = VideoProfileFields & Document & { created_at: Date; updated_at: Date; updated_by: string };

const fileSchema = new Schema<ProfileFile>(
  {
    folder: { type: String, enum: MODEL_FOLDERS, required: true },
    name: { type: String, required: true },
    url: { type: String, default: '' },
    size_gb: { type: Number, default: 0 },
  },
  { _id: false }
);

const schema = new Schema<IVideoProfile>(
  {
    key: { type: String, required: true, unique: true },
    label: { type: String, required: true },
    family: { type: String, enum: WORKFLOW_FAMILIES, required: true },
    enabled: { type: Boolean, default: true },
    rank: { type: Number, default: 100 },
    min_vram_mb: { type: Number, required: true },
    min_ram_mb: { type: Number, default: 0 },
    audio: { type: Boolean, default: false },
    fps: { type: Number, required: true },
    frame_step: { type: Number, required: true },
    frame_offset: { type: Number, default: 1 },
    max_frames: { type: Number, required: true },
    steps: { type: Schema.Types.Mixed, required: true },
    cfg: { type: Number, required: true },
    shift: { type: Number, default: 0 },
    sizes: { type: Schema.Types.Mixed, required: true },
    files: { type: [fileSchema], default: [] },
    custom_nodes: { type: String, default: '' },
    licence: { type: String, default: '' },
    licence_url: { type: String, default: '' },
    notes: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_profiles' }
);

export const VideoProfileModel =
  (mongoose.models.VideoGenProfile as mongoose.Model<IVideoProfile> | undefined) ?? mongoose.model<IVideoProfile>('VideoGenProfile', schema);
