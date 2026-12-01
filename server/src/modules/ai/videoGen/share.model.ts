import mongoose, { Schema, type Document } from 'mongoose';

/**
 * A finished video somebody can be sent: one export of a reel, its watch page
 * (`duncit.com/watch/<slug>`) and the short link that counts clicks on it.
 *
 * PRIVATE answers "not found" to everyone. A manager makes it PUBLIC; anyone
 * else asks, and it stays PRIVATE until a manager approves the run it waits on.
 * The file itself never has a public address of its own here: the watch page
 * reads it through a signed route that checks the share on every request, so
 * turning a video private stops it playing at once.
 */

export const SHARE_VISIBILITIES = ['PRIVATE', 'PUBLIC'] as const;
export type ShareVisibility = (typeof SHARE_VISIBILITIES)[number];

export interface IVideoShare extends Document {
  project_id: string;
  reel_project_id: string;
  export_id: string;
  slug: string;
  title: string;
  description: string;
  cta_label: string;
  cta_url: string;
  visibility: ShareVisibility;
  /** The run a manager decides, while a public share is being asked for; '' otherwise. */
  approval_run_id: string;
  published_at: Date | null;
  created_by_id: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

const shareSchema = new Schema<IVideoShare>(
  {
    project_id: { type: String, required: true, index: true },
    reel_project_id: { type: String, required: true },
    export_id: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 500 },
    cta_label: { type: String, default: '', maxlength: 60 },
    cta_url: { type: String, default: '', maxlength: 500 },
    visibility: { type: String, enum: SHARE_VISIBILITIES, default: 'PRIVATE' },
    approval_run_id: { type: String, default: '', index: true },
    published_at: { type: Date, default: null },
    created_by_id: { type: String, default: '' },
    created_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_shares' }
);

export const VideoShareModel =
  (mongoose.models.VideoGenShare as mongoose.Model<IVideoShare> | undefined) ?? mongoose.model<IVideoShare>('VideoGenShare', shareSchema);

/**
 * One viewing. `key` is the only name it has: a random id made for that page
 * load. `visitor` is filled only for someone who allowed analytics, and is a
 * hash that changes every day, so it can count people but not follow them.
 */
export interface IVideoView extends Document {
  share_id: string;
  key: string;
  visitor: string;
  device: string;
  watched_ms: number;
  furthest_ms: number;
  cta_clicked: boolean;
  created_at: Date;
  updated_at: Date;
}

const viewSchema = new Schema<IVideoView>(
  {
    share_id: { type: String, required: true },
    key: { type: String, required: true, unique: true },
    visitor: { type: String, default: '' },
    device: { type: String, default: '' },
    watched_ms: { type: Number, default: 0 },
    furthest_ms: { type: Number, default: 0 },
    cta_clicked: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'video_gen_views' }
);

viewSchema.index({ share_id: 1, created_at: -1 });

export const VideoViewModel =
  (mongoose.models.VideoGenView as mongoose.Model<IVideoView> | undefined) ?? mongoose.model<IVideoView>('VideoGenView', viewSchema);
