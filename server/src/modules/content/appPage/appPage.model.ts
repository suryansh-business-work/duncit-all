import { Schema, model, type Document, type Types } from 'mongoose';
import { TUTORIAL_LANGUAGES, type TutorialLanguage } from '@modules/support/tutorial/tutorial.model';

/**
 * What duncit.com/apps/<id> says about one app beyond its store facts: the
 * tagline, the about text, highlights, screenshots and a promo video. Written
 * in the Website portal (Apps); an app with no row shows nothing until one is
 * saved and published.
 */
export interface IAppPage extends Document {
  /** 'duncit' or a studio id — see appPage.apps. */
  app_id: string;
  tagline: string;
  about: string;
  highlights: string[];
  screenshots: string[];
  promo_video_url: string;
  promo_thumbnail_url: string;
  promo_duration_sec: number;
  /** The language the promo video is spoken in — what its captions are transcribed from. */
  promo_language: TutorialLanguage;
  is_published: boolean;
  updated_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const appPageSchema = new Schema<IAppPage>(
  {
    app_id: { type: String, required: true, trim: true, unique: true },
    tagline: { type: String, default: '', trim: true },
    about: { type: String, default: '', trim: true },
    highlights: { type: [String], default: [] },
    screenshots: { type: [String], default: [] },
    promo_video_url: { type: String, default: '', trim: true },
    promo_thumbnail_url: { type: String, default: '', trim: true },
    promo_duration_sec: { type: Number, default: 0, min: 0 },
    promo_language: { type: String, enum: TUTORIAL_LANGUAGES, default: 'en' },
    is_published: { type: Boolean, default: false },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { collection: 'app_pages', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const AppPageModel = model<IAppPage>('AppPage', appPageSchema);
