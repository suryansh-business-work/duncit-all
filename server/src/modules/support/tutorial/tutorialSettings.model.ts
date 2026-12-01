import { Schema, model, type Document } from 'mongoose';
import { UPLOAD_STORAGES, type UploadStorage } from '@modules/platform/upload/mediaStore';

/** Containers a browser and both apps can play. */
export const TUTORIAL_VIDEO_FORMATS = ['mp4', 'mov', 'webm', 'm4v'] as const;
export type TutorialVideoFormat = (typeof TUTORIAL_VIDEO_FORMATS)[number];

/**
 * Support › Learnings › Settings: where a video is kept, what a video must look
 * like to be accepted, and which actions members get on it. One document.
 */
export interface ITutorialSettings extends Document {
  singleton_key: string;
  /** AUTO: ImageKit, or the VPS over ImageKit's 20 MB ceiling. VPS / IMAGEKIT: always there. */
  video_storage: UploadStorage;
  max_video_mb: number;
  allowed_video_formats: TutorialVideoFormat[];
  min_duration_sec: number;
  max_duration_sec: number;
  require_vertical: boolean;
  require_thumbnail: boolean;
  require_description: boolean;
  allow_comments: boolean;
  allow_share: boolean;
  allow_download: boolean;
  allow_save: boolean;
  allow_rating: boolean;
  allow_report: boolean;
  /** Members may open a video's numbers (views, likes, shares…). */
  show_insights: boolean;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const tutorialSettingsSchema = new Schema<ITutorialSettings>(
  {
    singleton_key: { type: String, required: true, unique: true },
    video_storage: { type: String, enum: UPLOAD_STORAGES, default: 'AUTO' },
    max_video_mb: { type: Number, default: 100, min: 1, max: 300 },
    allowed_video_formats: { type: [String], enum: TUTORIAL_VIDEO_FORMATS, default: [...TUTORIAL_VIDEO_FORMATS] },
    min_duration_sec: { type: Number, default: 0, min: 0 },
    max_duration_sec: { type: Number, default: 900, min: 1 },
    require_vertical: { type: Boolean, default: false },
    require_thumbnail: { type: Boolean, default: false },
    require_description: { type: Boolean, default: false },
    allow_comments: { type: Boolean, default: true },
    allow_share: { type: Boolean, default: true },
    allow_download: { type: Boolean, default: false },
    allow_save: { type: Boolean, default: true },
    allow_rating: { type: Boolean, default: true },
    allow_report: { type: Boolean, default: true },
    show_insights: { type: Boolean, default: true },
    updated_by: { type: String, default: '' },
  },
  { collection: 'tutorial_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const TutorialSettingsModel = model<ITutorialSettings>('TutorialSettings', tutorialSettingsSchema);
