import mongoose, { Schema, type Document } from 'mongoose';
import { VIDEO_ASPECTS, VIDEO_PLATFORMS, type VideoAspect, type VideoPlatform } from './videoGen.types';
import type { VideoPlan } from './plan.sanitize';
import type { VideoScore } from './score';

/**
 * One marketing video being made: the brief a marketer wrote, the plan Deep
 * Think made of it, which take of each scene was picked, and the Reel Studio
 * reel the picked takes became. The clips themselves are jobs; the edit and
 * the exports are Reel Studio's.
 */

export const PLAN_STATUSES = ['NONE', 'PLANNING', 'READY', 'FAILED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export interface VideoBrief {
  idea: string;
  audience: string;
  platform: VideoPlatform;
  aspect: VideoAspect;
  length_s: number;
  tone: string;
  /** What the viewer should do, and where; both optional. */
  cta_label: string;
  cta_url: string;
}

export interface VideoTake {
  scene_id: string;
  job_id: string;
}

export interface IVideoProject extends Document {
  name: string;
  brief: VideoBrief;
  profile_key: string;
  plan_status: PlanStatus;
  plan_started_at: Date | null;
  plan_error: string;
  plan: VideoPlan | null;
  score: VideoScore | null;
  takes: VideoTake[];
  reel_project_id: string;
  created_by_id: string;
  created_by: string;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const briefSchema = new Schema<VideoBrief>(
  {
    idea: { type: String, required: true, maxlength: 2000 },
    audience: { type: String, default: '', maxlength: 300 },
    platform: { type: String, enum: VIDEO_PLATFORMS, required: true },
    aspect: { type: String, enum: VIDEO_ASPECTS, required: true },
    length_s: { type: Number, required: true },
    tone: { type: String, default: '', maxlength: 120 },
    cta_label: { type: String, default: '', maxlength: 60 },
    cta_url: { type: String, default: '', maxlength: 500 },
  },
  { _id: false }
);

const takeSchema = new Schema<VideoTake>({ scene_id: { type: String, required: true }, job_id: { type: String, required: true } }, { _id: false });

const schema = new Schema<IVideoProject>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    brief: { type: briefSchema, required: true },
    profile_key: { type: String, default: '' },
    plan_status: { type: String, enum: PLAN_STATUSES, default: 'NONE' },
    plan_started_at: { type: Date, default: null },
    plan_error: { type: String, default: '' },
    plan: { type: Schema.Types.Mixed, default: null },
    score: { type: Schema.Types.Mixed, default: null },
    takes: { type: [takeSchema], default: [] },
    reel_project_id: { type: String, default: '' },
    created_by_id: { type: String, default: '' },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_projects' }
);

schema.index({ updated_at: -1 });

export const VideoProjectModel =
  (mongoose.models.VideoGenProject as mongoose.Model<IVideoProject> | undefined) ?? mongoose.model<IVideoProject>('VideoGenProject', schema);
