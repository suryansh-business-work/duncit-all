import { Schema, model, type Document } from 'mongoose';
import { TUTORIAL_LANGUAGES, type TutorialLanguage } from '@modules/support/tutorial/tutorial.model';

/**
 * Subtitles for a video the website and the apps play: a Learning (TUTORIAL,
 * keyed by its id) or an app page's promo video (APP_PROMO, keyed by the app
 * id). One row per language. Made automatically — transcribed by Speech
 * Intelligence in the spoken language, translated by AI into the other — and
 * corrected by hand in the Website portal, after which an automatic run for
 * the same video never overwrites it.
 */
export const VIDEO_CAPTION_OWNERS = ['TUTORIAL', 'APP_PROMO'] as const;
export type VideoCaptionOwner = (typeof VIDEO_CAPTION_OWNERS)[number];

export const VIDEO_CAPTION_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;
export type VideoCaptionStatus = (typeof VIDEO_CAPTION_STATUSES)[number];

export const VIDEO_CAPTION_SOURCES = ['AUTO', 'EDITED'] as const;
export type VideoCaptionSource = (typeof VIDEO_CAPTION_SOURCES)[number];

export interface VideoCaptionCue {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface IVideoCaption extends Document {
  owner_kind: VideoCaptionOwner;
  owner_id: string;
  language: TutorialLanguage;
  status: VideoCaptionStatus;
  source: VideoCaptionSource;
  cues: VideoCaptionCue[];
  /** The video these cues were made for; a new video makes them stale. */
  video_url: string;
  /** Why the last automatic run failed; '' otherwise. */
  error: string;
  created_at: Date;
  updated_at: Date;
}

const cueSchema = new Schema<VideoCaptionCue>(
  {
    start_ms: { type: Number, required: true, min: 0 },
    end_ms: { type: Number, required: true, min: 0 },
    text: { type: String, required: true },
  },
  { _id: false }
);

const videoCaptionSchema = new Schema<IVideoCaption>(
  {
    owner_kind: { type: String, enum: VIDEO_CAPTION_OWNERS, required: true },
    owner_id: { type: String, required: true, trim: true },
    language: { type: String, enum: TUTORIAL_LANGUAGES, required: true },
    status: { type: String, enum: VIDEO_CAPTION_STATUSES, default: 'PENDING' },
    source: { type: String, enum: VIDEO_CAPTION_SOURCES, default: 'AUTO' },
    cues: { type: [cueSchema], default: [] },
    video_url: { type: String, default: '', trim: true },
    error: { type: String, default: '' },
  },
  { collection: 'video_captions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

videoCaptionSchema.index({ owner_kind: 1, owner_id: 1, language: 1 }, { unique: true });

export const VideoCaptionModel = model<IVideoCaption>('VideoCaption', videoCaptionSchema);
