import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { requestVideoCaptions } from '../videoCaption/videoCaption.service';
import { APP_PAGE_APP_IDS, isAppPageAppId } from './appPage.apps';
import { AppPageModel, type IAppPage } from './appPage.model';
import type { AppPageInput } from './appPage.validator';

type AppPageRow = Pick<
  IAppPage,
  | 'app_id'
  | 'tagline'
  | 'about'
  | 'highlights'
  | 'screenshots'
  | 'promo_video_url'
  | 'promo_thumbnail_url'
  | 'promo_duration_sec'
  | 'promo_language'
  | 'is_published'
  | 'updated_at'
>;

/** An app page as GraphQL returns it; an app with no row yet answers the empty, unpublished page. */
export const toAppPagePub = (appId: string, doc: AppPageRow | null) => ({
  app_id: appId,
  tagline: doc?.tagline ?? '',
  about: doc?.about ?? '',
  highlights: doc?.highlights ?? [],
  screenshots: doc?.screenshots ?? [],
  promo_video_url: doc?.promo_video_url ?? '',
  promo_thumbnail_url: doc?.promo_thumbnail_url ?? '',
  promo_duration_sec: doc?.promo_duration_sec ?? 0,
  promo_language: doc?.promo_language ?? 'en',
  is_published: doc?.is_published === true,
  updated_at: doc?.updated_at ? doc.updated_at.toISOString() : null,
});

const unknownApp = () => new GraphQLError('Pick an app from the list', { extensions: { code: 'BAD_USER_INPUT', field: 'app_id' } });

export const appPageService = {
  /** Every known app, in the registry's order, saved or not. */
  async list() {
    const docs = await AppPageModel.find({ app_id: { $in: APP_PAGE_APP_IDS } }).lean<AppPageRow[]>();
    const byId = new Map(docs.map((doc) => [doc.app_id, doc]));
    return APP_PAGE_APP_IDS.map((appId) => toAppPagePub(appId, byId.get(appId) ?? null));
  },

  /** What duncit.com/apps/<id> shows: null for an unknown app or a page not published yet. */
  async publicPage(appId: string) {
    if (!isAppPageAppId(appId)) return null;
    const doc = await AppPageModel.findOne({ app_id: appId, is_published: true }).lean<AppPageRow>();
    return doc ? toAppPagePub(appId, doc) : null;
  },

  /**
   * Create or change an app's page. Fields left out keep what is stored. A new
   * promo video has its captions made; a caption request that is refused never
   * fails the save (see requestVideoCaptions).
   */
  async save(appId: string, input: AppPageInput, actorId: string) {
    if (!isAppPageAppId(appId)) throw unknownApp();
    const before = await AppPageModel.findOne({ app_id: appId }).select('promo_video_url').lean();
    const doc = await AppPageModel.findOneAndUpdate(
      { app_id: appId },
      { $set: { ...input, updated_by: Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null } },
      { upsert: true, new: true }
    ).lean<AppPageRow>();
    const saved = toAppPagePub(appId, doc);
    if (saved.promo_video_url && saved.promo_video_url !== (before?.promo_video_url ?? '')) {
      await requestVideoCaptions({
        owner_kind: 'APP_PROMO',
        owner_id: appId,
        video_url: saved.promo_video_url,
        spoken: saved.promo_language,
        actorId,
      });
    }
    return saved;
  },
};
