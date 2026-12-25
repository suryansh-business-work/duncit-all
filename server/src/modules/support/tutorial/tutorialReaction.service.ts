import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { appFormat } from '@utils/app-time';
import { isOwnMediaUrl, videoSourceUrl } from '@utils/url';
import {
  TutorialActivityModel,
  TutorialRatingModel,
  TutorialSaveModel,
  type TutorialActivityKind,
} from './tutorialEngagement.model';
import { TutorialModel } from './tutorial.model';
import { countDown, countOf, countUp, mayWriteTutorial, requirePublished, type TutorialCounter } from './tutorial.access';
import { isDuplicateKey, notFound, toObjectId } from './tutorial.mappers';
import { extensionOf } from './tutorial.rules';
import { tutorialSettingsService } from './tutorialSettings.service';

const ACTIVITY_COUNTER: Record<TutorialActivityKind, TutorialCounter> = {
  PLAY: 'play_count',
  SHARE: 'share_count',
  DOWNLOAD: 'download_count',
};

/** The answer's counter. */
const ratingCounter = (helpful: boolean): TutorialCounter => (helpful ? 'helpful_count' : 'not_helpful_count');

/**
 * Write the member's activity for today and count it — once. A retry, a second
 * tap and a parallel call all land on the same unique row and count nothing.
 */
async function recordActivity(_id: Types.ObjectId, user_id: Types.ObjectId, kind: TutorialActivityKind): Promise<void> {
  try {
    await TutorialActivityModel.create({ tutorial_id: _id, user_id, kind, day: appFormat(new Date(), 'yyyy-MM-dd') });
  } catch (error) {
    if (isDuplicateKey(error)) return;
    throw error;
  }
  await countUp(_id, ACTIVITY_COUNTER[kind]);
}

/** The link that saves the stored file instead of playing it. */
export function downloadLink(videoUrl: string): string {
  const link = new URL(isOwnMediaUrl(videoUrl) ? videoUrl : videoSourceUrl(videoUrl));
  // nginx's /media/ answers `?download=1` as an attachment, ImageKit `ik-attachment`.
  if (isOwnMediaUrl(videoUrl)) link.searchParams.set('download', '1');
  else link.searchParams.set('ik-attachment', 'true');
  return link.toString();
}

/** A name a phone and a laptop both accept: the title's letters and digits, joined by dashes. */
export function downloadName(title: string, videoUrl: string): string {
  const base = title
    .normalize('NFKD')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .join('-')
    .slice(0, 80);
  return `${base || 'duncit-learning'}.${extensionOf(videoUrl) || 'mp4'}`;
}

/** Why a download is refused: each has its own code, so a screen can say which. */
type DownloadRefusal = 'DOWNLOADS_OFF' | 'FILE_NOT_DOWNLOADABLE';

function refuseDownload(tutorialId: string, code: DownloadRefusal, message: string, reason: string): GraphQLError {
  logs.server.warn('tutorial.download', 'refused', { tutorial_id: tutorialId, code, reason });
  return new GraphQLError(message, { extensions: { code } });
}

/** The saving link of a stored file; refused (and the real reason logged) when the stored link cannot be turned into one. */
function savingLink(tutorialId: string, videoUrl: string): string {
  try {
    if (!/^https?:\/\//i.test(videoUrl)) throw new Error('The stored video link is not an http(s) address');
    return downloadLink(videoUrl);
  } catch (error) {
    throw refuseDownload(tutorialId, 'FILE_NOT_DOWNLOADABLE', 'This video file cannot be downloaded', (error as Error).message);
  }
}

/** A member or other staff: the video must be published for them, and Support must allow downloads. */
async function assertMayDownload(tutorialId: string, roles: readonly string[]): Promise<void> {
  await requirePublished(tutorialId, roles);
  const settings = await tutorialSettingsService.get();
  if (!settings.allow_download) {
    throw refuseDownload(tutorialId, 'DOWNLOADS_OFF', 'Downloads are switched off for Learnings', 'allow_download is off');
  }
}

/** Member side: save, helpful / not helpful, share, download and play. */
export const tutorialReactionService = {
  /** Unsave if a save row exists, otherwise save. Counts move only by the row really written or removed. */
  async toggleSave(viewerId: string, tutorialId: string, roles: readonly string[] = []) {
    await tutorialSettingsService.assertAllowed('allow_save');
    const _id = await requirePublished(tutorialId, roles);
    const user_id = toObjectId(viewerId, 'user');
    const removed = await TutorialSaveModel.deleteOne({ tutorial_id: _id, user_id });
    if (removed.deletedCount > 0) {
      await countDown(_id, 'save_count');
      return { tutorial_id: String(_id), saved: false, save_count: await countOf(_id, 'save_count') };
    }
    try {
      await TutorialSaveModel.create({ tutorial_id: _id, user_id });
      await countUp(_id, 'save_count');
    } catch (error) {
      // A parallel tap saved it first, and that tap counted it.
      if (!isDuplicateKey(error)) throw error;
    }
    return { tutorial_id: String(_id), saved: true, save_count: await countOf(_id, 'save_count') };
  },

  /** The member's answer to "was this helpful?"; null takes it back. */
  async rate(viewerId: string, tutorialId: string, helpful: boolean | null, roles: readonly string[] = []) {
    await tutorialSettingsService.assertAllowed('allow_rating');
    const _id = await requirePublished(tutorialId, roles);
    const user_id = toObjectId(viewerId, 'user');
    const key = { tutorial_id: _id, user_id };
    const previous =
      helpful === null
        ? await TutorialRatingModel.findOneAndDelete(key).lean<{ helpful: boolean }>()
        : await TutorialRatingModel.findOneAndUpdate(
            key,
            { $set: { helpful } },
            { upsert: true, new: false, setDefaultsOnInsert: true }
          ).lean<{ helpful: boolean }>();
    if (previous && previous.helpful !== helpful) await countDown(_id, ratingCounter(previous.helpful));
    if (helpful !== null && previous?.helpful !== helpful) await countUp(_id, ratingCounter(helpful));
    const [helpful_count, not_helpful_count] = await Promise.all([
      countOf(_id, 'helpful_count'),
      countOf(_id, 'not_helpful_count'),
    ]);
    return { tutorial_id: String(_id), helpful, helpful_count, not_helpful_count };
  },

  /** The video started playing for this member. */
  async recordPlay(viewerId: string, tutorialId: string, roles: readonly string[] = []) {
    const _id = await requirePublished(tutorialId, roles);
    await recordActivity(_id, toObjectId(viewerId, 'user'), 'PLAY');
    return { tutorial_id: String(_id), count: await countOf(_id, 'play_count') };
  },

  /** The member handed the video's link out. */
  async recordShare(viewerId: string, tutorialId: string, roles: readonly string[] = []) {
    await tutorialSettingsService.assertAllowed('allow_share');
    const _id = await requirePublished(tutorialId, roles);
    await recordActivity(_id, toObjectId(viewerId, 'user'), 'SHARE');
    return { tutorial_id: String(_id), count: await countOf(_id, 'share_count') };
  },

  /**
   * Where the file is saved from. Someone who may write the video saves it at any
   * time, a draft included; everyone else only a published one, and only while
   * Support allows downloads. Only a published video's download is counted.
   */
  async download(viewerId: string, tutorialId: string, roles: readonly string[] = []) {
    const _id = toObjectId(tutorialId, 'tutorial_id');
    const doc = await TutorialModel.findById(_id).select('title video_url status audience').lean();
    if (!doc) throw notFound('Tutorial');
    if (!mayWriteTutorial(roles, doc)) await assertMayDownload(tutorialId, roles);
    const url = savingLink(tutorialId, doc.video_url);
    if (doc.status === 'PUBLISHED') await recordActivity(_id, toObjectId(viewerId, 'user'), 'DOWNLOAD');
    return { tutorial_id: String(_id), url, file_name: downloadName(doc.title, doc.video_url) };
  },
};
