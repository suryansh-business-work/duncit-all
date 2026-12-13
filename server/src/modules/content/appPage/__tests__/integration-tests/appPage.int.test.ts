/**
 * duncit.com/apps/<id>: the page the Website portal writes, what a visitor
 * reads without signing in, and the app's Learning videos under it.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { TutorialModel } from '@modules/support/tutorial/tutorial.model';
import { TutorialLikeModel, TutorialRatingModel, TutorialSaveModel, TutorialViewModel } from '@modules/support/tutorial/tutorialEngagement.model';
import { VideoCaptionModel } from '../../../videoCaption/videoCaption.model';
import { APP_PAGE_APP_IDS, isAppPageAppId } from '../../appPage.apps';
import { AppPageModel } from '../../appPage.model';
import { appPageResolvers } from '../../appPage.resolver';
import { appPageService } from '../../appPage.service';

const { Query, Mutation } = appPageResolvers;
const VIDEO = 'https://ik.imagekit.io/duncit/production/website/apps/venue.mp4';
const newId = () => new Types.ObjectId().toHexString();
const websiteManager = (id = newId()) => makeContext({ id, roles: ['WEBSITE_MANAGER'] });
const member = (id = newId()) => makeContext({ id, roles: ['USER'] });

const learning = (over: Record<string, unknown> = {}) =>
  TutorialModel.create({ title: 'Open your venue', topic: 'venues', language: 'en', video_url: VIDEO, status: 'PUBLISHED', apps: ['venue'], ...over });

async function refusedWith(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    return error as { extensions: Record<string, unknown> };
  }
  throw new Error('expected a refusal');
}

beforeAll(async () => {
  await Promise.all([AppPageModel.createIndexes(), VideoCaptionModel.createIndexes()]);
});

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
});

describe('the apps', () => {
  it('are the member app and the five studio apps, in the registry’s order', () => {
    expect(APP_PAGE_APP_IDS).toEqual(['duncit', 'venue', 'host', 'club', 'brand', 'gig']);
    expect(isAppPageAppId('venue')).toBe(true);
    expect(isAppPageAppId('crm')).toBe(false);
  });
});

describe('appPages', () => {
  it('lists every app, an unsaved one empty and unpublished', async () => {
    await AppPageModel.create({ app_id: 'host', tagline: 'Host pods', is_published: true });
    await AppPageModel.create({ app_id: 'retired-app', tagline: 'Gone' });
    const pages = await Query.appPages({}, {}, websiteManager());
    expect(pages.map((page) => page.app_id)).toEqual(APP_PAGE_APP_IDS);
    expect(pages[0]).toEqual({
      app_id: 'duncit',
      tagline: '',
      about: '',
      highlights: [],
      screenshots: [],
      promo_video_url: '',
      promo_thumbnail_url: '',
      promo_duration_sec: 0,
      promo_language: 'en',
      is_published: false,
      updated_at: null,
    });
    expect(pages[2]).toMatchObject({ app_id: 'host', tagline: 'Host pods', is_published: true, updated_at: expect.any(String) });
  });

  it('is for the Website portal’s seats only', () => {
    expect(() => Query.appPages({}, {}, member())).toThrow(expect.objectContaining({ extensions: { code: 'FORBIDDEN' } }));
    expect(() => Query.appPages({}, {}, makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] }))).toThrow('Access Denied');
    expect(() => Query.appPages({}, {}, makeContext())).toThrow('Not authenticated');
  });
});

describe('saveAppPage', () => {
  const input = {
    tagline: ' Run your venue ',
    about: 'Bookings, slots and payouts.',
    highlights: [' Slots ', 'Payouts'],
    screenshots: ['https://ik.imagekit.io/duncit/a.png'],
    promo_video_url: VIDEO,
    promo_thumbnail_url: '',
    promo_duration_sec: 45,
    promo_language: 'hi',
    is_published: true,
  };

  it('creates the page and asks for the promo video’s subtitles in its spoken language', async () => {
    const actor = newId();
    const saved = await Mutation.saveAppPage({}, { app_id: 'venue', input }, websiteManager(actor));
    expect(saved).toMatchObject({ app_id: 'venue', tagline: 'Run your venue', highlights: ['Slots', 'Payouts'], promo_language: 'hi', is_published: true });
    expect(String((await AppPageModel.findOne({ app_id: 'venue' }).lean())?.updated_by)).toBe(actor);
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ source_id: 'APP_PROMO:venue', media: { kind: 'MEDIA_URL', value: VIDEO }, options: { task: 'TRANSCRIBE', language: 'hi' } })
    );
    expect(await VideoCaptionModel.countDocuments({ owner_kind: 'APP_PROMO', owner_id: 'venue', status: 'PENDING' })).toBe(2);
  });

  it('keeps fields left out, and asks again only when the promo video changes', async () => {
    await Mutation.saveAppPage({}, { app_id: 'venue', input }, websiteManager());
    enqueue.mockClear();
    const changed = await Mutation.saveAppPage({}, { app_id: 'venue', input: { tagline: 'New line' } }, websiteManager());
    expect(changed).toMatchObject({ tagline: 'New line', about: 'Bookings, slots and payouts.', promo_video_url: VIDEO });
    expect(enqueue).not.toHaveBeenCalled();
    await Mutation.saveAppPage({}, { app_id: 'venue', input: { promo_video_url: '' } }, websiteManager());
    expect(enqueue).not.toHaveBeenCalled();
    await Mutation.saveAppPage({}, { app_id: 'venue', input: { promo_video_url: `${VIDEO}?v=2` } }, websiteManager());
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it('saves even when the subtitles cannot be asked for', async () => {
    enqueue.mockRejectedValueOnce(new Error('No speech-to-text provider is available.'));
    await expect(Mutation.saveAppPage({}, { app_id: 'gig', input: { promo_video_url: VIDEO } }, websiteManager())).resolves.toMatchObject({ app_id: 'gig' });
    expect(await VideoCaptionModel.countDocuments({ owner_id: 'gig', status: 'FAILED' })).toBe(2);
  });

  it('refuses an unknown app and every rule the portal form checks', async () => {
    expect((await refusedWith(() => Mutation.saveAppPage({}, { app_id: 'crm', input: {} }, websiteManager()))).extensions).toMatchObject({
      code: 'BAD_USER_INPUT',
      field: 'app_id',
    });
    const errorsOf = async (bad: Record<string, unknown>) =>
      (await refusedWith(() => Mutation.saveAppPage({}, { app_id: 'venue', input: bad }, websiteManager()))).extensions.errors as string[];
    expect((await errorsOf({ tagline: 'x'.repeat(121) }))[0]).toContain('at most 120');
    expect((await errorsOf({ about: 'x'.repeat(4001) }))[0]).toContain('at most 4000');
    expect(await errorsOf({ highlights: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })).toEqual(['At most 6 highlights']);
    expect(await errorsOf({ highlights: ['  '] })).toEqual(['Write the highlight or remove it']);
    expect(await errorsOf({ screenshots: ['http://ik.imagekit.io/a.png'] })).toEqual(['Each screenshot must be an https link']);
    expect(await errorsOf({ screenshots: Array.from({ length: 9 }, () => 'https://ik.imagekit.io/a.png') })).toEqual(['At most 8 screenshots']);
    expect(await errorsOf({ promo_video_url: 'ftp://x' })).toEqual(['The promo video must be an https link']);
    expect(await errorsOf({ promo_thumbnail_url: 'nope' })).toEqual(['The promo thumbnail must be an https link']);
    expect((await errorsOf({ promo_duration_sec: 901 }))[0]).toContain('less than or equal to 900');
    expect((await errorsOf({ promo_language: 'fr' }))[0]).toContain('one of the following values: en, hi');
    expect(await AppPageModel.countDocuments()).toBe(0);
  });

  it('records no editor for an actor id that is not a user id', async () => {
    await appPageService.save('host', { tagline: 'Hosts' }, 'system');
    expect((await AppPageModel.findOne({ app_id: 'host' }).lean())?.updated_by).toBeNull();
  });

  it('refuses a member', async () => {
    expect((await refusedWith(() => Mutation.saveAppPage({}, { app_id: 'venue', input }, member()))).extensions.code).toBe('FORBIDDEN');
  });
});

describe('publicAppPage', () => {
  it('shows a published page to anyone, and nothing for a draft or an unknown app', async () => {
    await AppPageModel.create({ app_id: 'club', tagline: 'Run your club', is_published: true });
    await AppPageModel.create({ app_id: 'brand', tagline: 'Draft' });
    expect(await Query.publicAppPage({}, { app_id: 'club' })).toMatchObject({ app_id: 'club', tagline: 'Run your club' });
    expect(await Query.publicAppPage({}, { app_id: 'brand' })).toBeNull();
    expect(await Query.publicAppPage({}, { app_id: 'crm' })).toBeNull();
  });
});

describe('publicAppVideos', () => {
  beforeAll(async () => {
    await Promise.all([TutorialLikeModel.createIndexes(), TutorialViewModel.createIndexes(), TutorialSaveModel.createIndexes(), TutorialRatingModel.createIndexes()]);
  });

  it('lists the app’s published videos in curated order with their views, a visitor’s flags all off', async () => {
    const second = await learning({ title: 'Second', sort_order: 2, view_count: 3 });
    const first = await learning({ title: 'First', sort_order: 1, view_count: 4 });
    await learning({ title: 'Draft', status: 'DRAFT', view_count: 50 });
    await learning({ title: 'Host only', apps: ['host'], view_count: 70 });
    const visitor = await Query.publicAppVideos({}, { app_id: 'venue' }, makeContext());
    expect(visitor.total).toBe(2);
    expect(visitor.total_views).toBe(7);
    expect(visitor.rows.map((row) => row.title)).toEqual(['First', 'Second']);
    expect(visitor.rows[0]).toMatchObject({ apps: ['venue'], liked_by_me: false, watched_by_me: false, saved_by_me: false, helpful_by_me: null });

    const viewer = newId();
    await TutorialLikeModel.create({ tutorial_id: first._id, user_id: viewer });
    await TutorialRatingModel.create({ tutorial_id: second._id, user_id: viewer, helpful: true });
    const signedIn = await Query.publicAppVideos({}, { app_id: 'venue', page: 2, page_size: 1 }, member(viewer));
    expect(signedIn).toMatchObject({ total: 2, total_views: 7 });
    expect(signedIn.rows.map((row) => [row.title, row.liked_by_me, row.helpful_by_me])).toEqual([['Second', false, true]]);
    const firstPage = await Query.publicAppVideos({}, { app_id: 'venue', page_size: 1 }, member(viewer));
    expect(firstPage.rows.map((row) => [row.title, row.liked_by_me])).toEqual([['First', true]]);
  });

  it('is empty for an app with no videos, an unknown app, and while Learnings is switched off', async () => {
    await learning();
    expect(await Query.publicAppVideos({}, { app_id: 'gig' }, makeContext())).toEqual({ rows: [], total: 0, total_views: 0 });
    expect(await Query.publicAppVideos({}, { app_id: 'crm' }, makeContext())).toEqual({ rows: [], total: 0, total_views: 0 });
    await FeatureFlagModel.updateOne({ key: SUPPORT_FLAG.TUTORIALS }, { $set: { enabled: false } });
    invalidateFeatureFlagCache();
    expect(await Query.publicAppVideos({}, { app_id: 'venue' }, makeContext())).toEqual({ rows: [], total: 0, total_views: 0 });
  });
});
