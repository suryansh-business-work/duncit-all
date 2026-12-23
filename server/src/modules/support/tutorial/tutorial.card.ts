import { Types } from 'mongoose';
import { TutorialModel } from './tutorial.model';
import { PUBLIC_AUDIENCE } from './tutorial.audience';

/** Our own CDN cuts a still from a video on request. */
const IMAGEKIT_HOST = /(^|\.)imagekit\.io$/i;

/** The cover Support chose, else a still of the video when its store can make one. */
export function tutorialImage(thumbnailUrl: string | undefined, videoUrl: string): string {
  if (thumbnailUrl) return thumbnailUrl;
  const link = new URL(videoUrl);
  if (!IMAGEKIT_HOST.test(link.hostname)) return '';
  return `${link.origin}${link.pathname}/ik-thumbnail.jpg`;
}

/** What a shared link's card shows of a published member tutorial; null for anything else (a staff-only one included). */
export async function tutorialCard(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const doc = await TutorialModel.findOne({ _id: id, status: 'PUBLISHED', ...PUBLIC_AUDIENCE })
    .select('title description thumbnail_url video_url')
    .lean();
  if (!doc) return null;
  return {
    id: String(doc._id),
    title: doc.title,
    description: doc.description,
    image_url: tutorialImage(doc.thumbnail_url, doc.video_url),
  };
}
