import { Types } from 'mongoose';
import { TutorialModel, type TutorialLanguage } from '@modules/support/tutorial/tutorial.model';
import { AppPageModel } from '../appPage/appPage.model';
import { isAppPageAppId } from '../appPage/appPage.apps';
import type { VideoCaptionOwner } from './videoCaption.model';

/** The video a caption track belongs to, as it stands now. */
export interface CaptionOwner {
  video_url: string;
  /** The language the video is spoken in. */
  language: TutorialLanguage;
  /** Anyone may read its finished captions: a published member Learning or a published app page. */
  is_public: boolean;
  /** A published staff-only Learning: its portal's staff read its finished captions. Null otherwise. */
  staff_portal?: string | null;
}

async function tutorialOwner(id: string): Promise<CaptionOwner | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  const doc = await TutorialModel.findById(id).select('video_url language status audience portal').lean();
  if (!doc) return null;
  const published = doc.status === 'PUBLISHED';
  const staff = doc.audience === 'STAFF';
  return {
    video_url: doc.video_url,
    language: doc.language,
    is_public: published && !staff,
    staff_portal: published && staff ? doc.portal : null,
  };
}

async function appPromoOwner(appId: string): Promise<CaptionOwner | null> {
  if (!isAppPageAppId(appId)) return null;
  const doc = await AppPageModel.findOne({ app_id: appId }).select('promo_video_url promo_language is_published').lean();
  if (!doc) return null;
  return { video_url: doc.promo_video_url, language: doc.promo_language, is_public: doc.is_published, staff_portal: null };
}

/** The owner, or null when the id names nothing. */
export const captionOwner = (kind: VideoCaptionOwner, id: string): Promise<CaptionOwner | null> =>
  kind === 'TUTORIAL' ? tutorialOwner(id) : appPromoOwner(id);

/** `TUTORIAL:<id>` — the speech job's source id. */
export const captionSourceId = (kind: VideoCaptionOwner, id: string): string => `${kind}:${id}`;

/** The owner a speech job's source id names, or null for one this module did not write. */
export function parseCaptionSourceId(sourceId: string): { kind: VideoCaptionOwner; id: string } | null {
  const at = sourceId.indexOf(':');
  const kind = sourceId.slice(0, at);
  const id = sourceId.slice(at + 1);
  if (at < 0 || !id || (kind !== 'TUTORIAL' && kind !== 'APP_PROMO')) return null;
  return { kind, id };
}
