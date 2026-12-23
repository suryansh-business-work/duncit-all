/**
 * A staff-only Learning is watched in the Learning console alone: every member,
 * partner and public read leaves it out, and to anyone outside its portal it does
 * not exist. A Learning saved before the field is a member one.
 */
jest.mock('@modules/content/report/report.email', () => ({
  sendReportNotice: jest.fn().mockResolvedValue(undefined),
  sendContentReportMessage: jest.fn().mockResolvedValue(null),
}));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { appPageResolvers } from '@modules/content/appPage/appPage.resolver';
import { contentReportResolvers } from '@modules/content/report/report.resolver';
import { reportCategoryService } from '@modules/content/report/reportCategory.service';
import { resolveShareDestination } from '@modules/crm/marketing/shortLink.share';
import { cardForLink } from '@modules/crm/marketing/shortLink.preview';
import { linkPreviewService } from '@modules/platform/linkPreview/linkPreview.service';
import { TutorialModel, TutorialTopicModel, type ITutorial } from '../../tutorial.model';
import { toTutorialPub } from '../../tutorial.mappers';
import { tutorialResolvers } from '../../tutorial.resolver';
import { VIDEO, changeSettings, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const member = () => as('USER');
const partner = () => as('VENUE_OWNER', 'HOST', 'CLUB_ADMIN');
const crmStaff = () => as('CRM_MANAGER');

/** A published staff-only Learning for the CRM console. */
const staffOnly = (over: Record<string, unknown> = {}) => tutorial({ title: 'CRM: log a call', audience: 'STAFF', portal: 'crm', apps: ['venue'], ...over });

beforeEach(async () => {
  await enableSupport();
  await changeSettings({ allow_download: true });
});

describe('the member feed (tutorials)', () => {
  it('lists the member videos and never a staff-only one, for a member or for staff', async () => {
    await tutorial({ title: 'Join a pod' });
    const hidden = await staffOnly();
    for (const ctx of [member(), crmStaff(), as('SUPER_ADMIN')]) {
      const page = await Query.tutorials({}, {}, ctx);
      expect(page.rows.map((row) => row.title)).toEqual(['Join a pod']);
      expect(page.total).toBe(1);
    }
    const searched = await Query.tutorials({}, { search: 'CRM' }, member());
    expect(searched.rows).toEqual([]);
    // A shared link naming it puts nothing first.
    const focused = await Query.tutorials({}, { focus: hidden.id }, member());
    expect(focused.rows.map((row) => row.title)).toEqual(['Join a pod']);
  });
});

describe('duncit.com/apps (publicAppVideos)', () => {
  it('leaves a staff-only video out even when it is tagged with the app', async () => {
    await tutorial({ title: 'Open your venue', apps: ['venue'], view_count: 2 });
    await staffOnly({ view_count: 40 });
    const page = await appPageResolvers.Query.publicAppVideos({}, { app_id: 'venue' }, makeContext());
    expect(page.rows.map((row) => row.title)).toEqual(['Open your venue']);
    expect(page).toMatchObject({ total: 1, total_views: 2 });
  });
});

describe('the comments', () => {
  it('are not there for a visitor, a member or another portal, and are for its portal staff', async () => {
    const { id } = await staffOnly();
    for (const ctx of [makeContext(), member(), as('FINANCE_MANAGER')]) {
      expect((await refusal(() => Query.tutorialComments({}, { tutorial_id: id }, ctx))).extensions.code).toBe('NOT_FOUND');
    }
    expect(await Query.tutorialComments({}, { tutorial_id: id }, crmStaff())).toMatchObject({ rows: [], total: 0 });
  });
});

describe('what a person does with a video', () => {
  const actions = (id: string) => [
    (ctx: ReturnType<typeof makeContext>) => Mutation.toggleTutorialLike({}, { tutorial_id: id }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.addTutorialComment({}, { tutorial_id: id, text: 'Clear' }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.markTutorialWatched({}, { tutorial_id: id }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.toggleTutorialSave({}, { tutorial_id: id }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.rateTutorial({}, { tutorial_id: id, helpful: true }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.recordTutorialPlay({}, { tutorial_id: id }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.recordTutorialShare({}, { tutorial_id: id }, ctx),
    (ctx: ReturnType<typeof makeContext>) => Mutation.downloadTutorial({}, { tutorial_id: id }, ctx),
  ];

  it('is refused as not found for a member, a partner and staff of another portal, and counts nothing', async () => {
    const { id } = await staffOnly();
    for (const ctx of [member(), partner(), as('FINANCE_MANAGER')]) {
      const codes = await Promise.all(actions(id).map((run) => refusal(() => run(ctx)).then((error) => error.extensions.code)));
      expect(codes).toEqual(actions(id).map(() => 'NOT_FOUND'));
    }
    const doc = await TutorialModel.findById(id).lean();
    expect(doc).toMatchObject({ like_count: 0, comment_count: 0, view_count: 0, save_count: 0, play_count: 0, share_count: 0, download_count: 0 });
  });

  it('works for its portal staff: play, watch, like and the rest', async () => {
    const { id } = await staffOnly();
    const ctx = crmStaff();
    expect(await Mutation.recordTutorialPlay({}, { tutorial_id: id }, ctx)).toEqual({ tutorial_id: id, count: 1 });
    expect(await Mutation.markTutorialWatched({}, { tutorial_id: id }, ctx)).toEqual({ tutorial_id: id, watched: true, view_count: 1 });
    expect(await Mutation.toggleTutorialLike({}, { tutorial_id: id }, ctx)).toMatchObject({ liked: true, like_count: 1 });
    expect(await Mutation.addTutorialComment({}, { tutorial_id: id, text: 'Useful' }, ctx)).toMatchObject({ text: 'Useful', is_mine: true });
    expect(await Mutation.toggleTutorialSave({}, { tutorial_id: id }, ctx)).toMatchObject({ saved: true });
    expect(await Mutation.rateTutorial({}, { tutorial_id: id, helpful: true }, ctx)).toMatchObject({ helpful: true, helpful_count: 1 });
    expect(await Mutation.recordTutorialShare({}, { tutorial_id: id }, ctx)).toMatchObject({ count: 1 });
    expect(await Mutation.downloadTutorial({}, { tutorial_id: id }, ctx)).toMatchObject({ tutorial_id: id });
    // The Learning console's own seat watches every portal's.
    expect(await Mutation.recordTutorialPlay({}, { tutorial_id: id }, as('LEARNING_MANAGER'))).toEqual({ tutorial_id: id, count: 2 });
  });

  it('is refused for a draft staff-only video, even to its portal staff', async () => {
    const { id } = await staffOnly({ status: 'DRAFT' });
    expect((await refusal(() => Mutation.recordTutorialPlay({}, { tutorial_id: id }, crmStaff()))).extensions.code).toBe('NOT_FOUND');
  });
});

describe('sharing and reporting', () => {
  it('mints no share link and gives no card for a staff-only video', async () => {
    const { id } = await staffOnly();
    expect(await resolveShareDestination('TUTORIAL', id)).toBeNull();
    expect(await linkPreviewService.resolve('TUTORIAL', id, null)).toBeNull();
    expect(await cardForLink({ destination_url: `https://mweb.duncit.test/learnings?v=${id}` }, { readPage: false })).toBeNull();
  });

  it('refuses a report on a staff-only video as not found', async () => {
    await reportCategoryService.seedDefaults();
    const [category] = await reportCategoryService.listActive();
    const { id } = await staffOnly();
    const report = (ctx: ReturnType<typeof makeContext>) =>
      contentReportResolvers.Mutation.reportTutorial({}, { tutorial_id: id, reason: category.key, details: 'Wrong' }, ctx);
    expect((await refusal(() => report(member()))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => report(crmStaff()))).extensions.code).toBe('NOT_FOUND');
  });
});

describe('a Learning saved before staff-only videos existed', () => {
  async function legacy() {
    await TutorialTopicModel.updateOne({ key: 'joining' }, { $setOnInsert: { key: 'joining', label: 'Joining pods' } }, { upsert: true });
    const now = new Date();
    const { insertedId } = await TutorialModel.collection.insertOne({
      title: 'Old one',
      description: '',
      topic: 'joining',
      language: 'en',
      video_url: VIDEO,
      status: 'PUBLISHED',
      sort_order: 0,
      apps: ['venue'],
      audio_versions: [],
      created_at: now,
      updated_at: now,
    });
    return String(insertedId);
  }

  it('reads as a member video with no portal, playlist or chapters, and everyone may watch it', async () => {
    const id = await legacy();
    const page = await Query.tutorials({}, {}, member());
    expect(page.rows).toEqual([expect.objectContaining({ id, audience: 'PUBLIC', portal: null, playlist: null, chapters: [] })]);
    expect((await appPageResolvers.Query.publicAppVideos({}, { app_id: 'venue' }, makeContext())).total).toBe(1);
    expect(await Mutation.recordTutorialPlay({}, { tutorial_id: id }, member())).toEqual({ tutorial_id: id, count: 1 });
    expect(await resolveShareDestination('TUTORIAL', id)).not.toBeNull();
  });

  it('stays a member video when an older Support portal edits it without the new fields', async () => {
    const id = await legacy();
    const edited = await Mutation.updateTutorial(
      {},
      { tutorial_id: id, input: { title: 'Renamed', topic: 'joining', language: 'en', video_url: VIDEO } },
      as('SUPPORT_MANAGER')
    );
    expect(edited).toMatchObject({ title: 'Renamed', audience: 'PUBLIC', portal: null, chapters: [] });
  });

  it('maps a stored row without the fields as a member video', () => {
    const row = { _id: newId(), title: 't', topic: 'joining', language: 'en', video_url: VIDEO, status: 'PUBLISHED' } as unknown as ITutorial;
    expect(toTutorialPub(row)).toMatchObject({ audience: 'PUBLIC', portal: null, playlist: null, chapters: [] });
  });

  it('is never the Learning console\'s to edit or delete', async () => {
    const id = await legacy();
    const learning = as('LEARNING_MANAGER');
    expect((await refusal(() => Mutation.deleteTutorial({}, { tutorial_id: id }, learning))).extensions.code).toBe('FORBIDDEN');
    expect((await refusal(() => Mutation.setTutorialStatus({}, { tutorial_id: id, status: 'DRAFT' }, learning))).extensions.code).toBe('FORBIDDEN');
    expect(await TutorialModel.exists({ _id: id, status: 'PUBLISHED' })).not.toBeNull();
  });

  it('is reported in Insights as a member video, beside a staff-only one with its portal', async () => {
    await legacy();
    await staffOnly();
    const report = await Query.tutorialInsights({}, { from: '2026-01-01', to: '2026-01-02' }, as('SUPPORT_MANAGER'));
    const rows = report.top_tutorials.map(({ title, audience, portal }) => ({ title, audience, portal }));
    expect(rows).toEqual(
      expect.arrayContaining([
        { title: 'Old one', audience: 'PUBLIC', portal: null },
        { title: 'CRM: log a call', audience: 'STAFF', portal: 'crm' },
      ])
    );
  });
});
