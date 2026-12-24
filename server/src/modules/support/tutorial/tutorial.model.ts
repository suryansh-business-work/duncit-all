import { Schema, model, Types, type Document } from 'mongoose';

/**
 * Short how-to videos the Support portal publishes and members watch from the
 * app's menu (Tutorials). The counters are denormalised for the feed and the
 * Support dashboard; each one moves ONLY when its engagement row (like, comment,
 * view, save, rating, play, share, download) was really created or removed — see
 * tutorialEngagement.service and tutorialReaction.service.
 */
export const TUTORIAL_LANGUAGES = ['en', 'hi'] as const;
export type TutorialLanguage = (typeof TUTORIAL_LANGUAGES)[number];

export const TUTORIAL_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type TutorialStatus = (typeof TUTORIAL_STATUSES)[number];

/**
 * Who may watch it. PUBLIC is every member surface (app, mWeb, duncit.com/apps);
 * STAFF is the Learning console only, for the staff of one portal. A row written
 * before the field has none and reads as PUBLIC.
 */
export const TUTORIAL_AUDIENCES = ['PUBLIC', 'STAFF'] as const;
export type TutorialAudience = (typeof TUTORIAL_AUDIENCES)[number];

/** A jump point inside a video: the player lists them under it. */
export interface ITutorialChapter {
  start_sec: number;
  title: string;
}

/** The same recording spoken in another language, on the same timeline. */
export interface ITutorialAudioVersion {
  language: TutorialLanguage;
  video_url: string;
  duration_sec: number;
}

/** A lower-quality copy of the video, for slow connections. */
export interface ITutorialRendition {
  label: string;
  height: number;
  url: string;
  size_bytes: number;
}

export interface ITutorial extends Document {
  title: string;
  description: string;
  /** A TutorialTopic `key`. */
  topic: string;
  language: TutorialLanguage;
  video_url: string;
  thumbnail_url: string;
  duration_sec: number;
  /** [] when it is only spoken in `language`. */
  audio_versions: ITutorialAudioVersion[];
  status: TutorialStatus;
  sort_order: number;
  /** The duncit.com/apps ids this learning is listed under; [] for none. */
  apps: string[];
  /** Missing on rows written before the field: those are PUBLIC. */
  audience?: TutorialAudience;
  /** The staff portal key of a STAFF video (see tutorial.audience); null for PUBLIC. */
  portal?: string | null;
  /** The playlist it is grouped under in the Learning console; '' for none. */
  playlist?: string;
  chapters?: ITutorialChapter[];
  /** Links the English and Hindi recordings of one video (e.g. CRM-001); missing on older rows. */
  pair_key?: string | null;
  /** Lower-quality copies of video_url, best first; missing on older rows. */
  renditions?: ITutorialRendition[];
  /** Bytes of video_url; 0 or missing when unknown. */
  size_bytes?: number;
  created_by: Types.ObjectId | null;
  like_count: number;
  comment_count: number;
  /** Unique viewers — one per (tutorial, member) TutorialView row. */
  view_count: number;
  /** Plays, shares and downloads count a member once a day — see TutorialActivity. */
  play_count: number;
  share_count: number;
  download_count: number;
  save_count: number;
  helpful_count: number;
  not_helpful_count: number;
  created_at: Date;
  updated_at: Date;
}

const tutorialAudioVersionSchema = new Schema<ITutorialAudioVersion>(
  {
    language: { type: String, enum: TUTORIAL_LANGUAGES, required: true },
    video_url: { type: String, required: true, trim: true },
    duration_sec: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const tutorialChapterSchema = new Schema<ITutorialChapter>(
  {
    start_sec: { type: Number, required: true, min: 0 },
    title: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const tutorialRenditionSchema = new Schema<ITutorialRendition>(
  {
    label: { type: String, required: true, trim: true },
    height: { type: Number, required: true, min: 1 },
    url: { type: String, required: true, trim: true },
    size_bytes: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const tutorialSchema = new Schema<ITutorial>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    topic: { type: String, required: true, trim: true, index: true },
    language: { type: String, enum: TUTORIAL_LANGUAGES, required: true },
    video_url: { type: String, required: true, trim: true },
    thumbnail_url: { type: String, default: '', trim: true },
    duration_sec: { type: Number, default: 0, min: 0 },
    audio_versions: { type: [tutorialAudioVersionSchema], default: [] },
    status: { type: String, enum: TUTORIAL_STATUSES, default: 'DRAFT' },
    sort_order: { type: Number, default: 0 },
    apps: { type: [String], default: [] },
    audience: { type: String, enum: TUTORIAL_AUDIENCES, default: 'PUBLIC' },
    portal: { type: String, default: null, trim: true },
    playlist: { type: String, default: '', trim: true },
    chapters: { type: [tutorialChapterSchema], default: [] },
    pair_key: { type: String, trim: true },
    renditions: { type: [tutorialRenditionSchema], default: [] },
    size_bytes: { type: Number, default: 0, min: 0 },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    like_count: { type: Number, default: 0, min: 0 },
    comment_count: { type: Number, default: 0, min: 0 },
    view_count: { type: Number, default: 0, min: 0 },
    play_count: { type: Number, default: 0, min: 0 },
    share_count: { type: Number, default: 0, min: 0 },
    download_count: { type: Number, default: 0, min: 0 },
    save_count: { type: Number, default: 0, min: 0 },
    helpful_count: { type: Number, default: 0, min: 0 },
    not_helpful_count: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// The member feed: published, narrowed by language and topic, in curated order.
tutorialSchema.index({ status: 1, language: 1, topic: 1, sort_order: 1, created_at: -1 });
// An app's Learning videos on duncit.com/apps/<id>, in the same curated order.
tutorialSchema.index({ status: 1, apps: 1, sort_order: 1, created_at: -1 });

// The Learning console: a portal's published staff videos, by playlist, in curated order.
tutorialSchema.index({ audience: 1, status: 1, portal: 1, playlist: 1, sort_order: 1 });
// The same list whatever the audience (a member video can be filed under a portal too), and the Learning reports' catalog.
tutorialSchema.index({ status: 1, portal: 1, playlist: 1, sort_order: 1 });
// The other-language recording of a video: every row of one pair_key.
tutorialSchema.index({ pair_key: 1 });

export const TutorialModel = model<ITutorial>('Tutorial', tutorialSchema);

export interface ITutorialTopic extends Document {
  /** Stable slug stored on each tutorial — never shown to members. */
  key: string;
  label: string;
  sort_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

const tutorialTopicSchema = new Schema<ITutorialTopic>(
  {
    key: { type: String, required: true, trim: true, lowercase: true, unique: true },
    label: { type: String, required: true, trim: true },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const TutorialTopicModel = model<ITutorialTopic>('TutorialTopic', tutorialTopicSchema);
