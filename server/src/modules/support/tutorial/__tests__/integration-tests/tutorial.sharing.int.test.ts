/**
 * A shared Learnings video: the tracked link's destination, the card a crawler
 * reads, and a report filed on it all the way to Legal's take-down.
 */
jest.mock('@modules/content/report/report.email', () => ({
  sendReportNotice: jest.fn().mockResolvedValue(undefined),
  sendContentReportMessage: jest.fn().mockResolvedValue(null),
}));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { resolveShareDestination, shareCampaignFor } from '@modules/crm/marketing/shortLink.share';
import { cardForLink } from '@modules/crm/marketing/shortLink.preview';
import { linkPreviewService } from '@modules/platform/linkPreview/linkPreview.service';
import { contentReportResolvers } from '@modules/content/report/report.resolver';
import { reportCategoryService } from '@modules/content/report/reportCategory.service';
import { TutorialModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { VIDEO, changeSettings, newId, refusal, tutorial } from './tutorial.helpers';

const { Mutation } = contentReportResolvers;
const memberCtx = (id = newId()) => makeContext({ id, roles: ['USER'] });
const legalCtx = () => makeContext({ id: newId(), roles: ['LEGAL_MANAGER'] });

describe('the tracked link', () => {
  it('points at the Learnings page with the video named, under its own campaign', async () => {
    const { id } = await tutorial({ title: 'Join a pod' });
    const destination = await resolveShareDestination('TUTORIAL', id);
    expect(destination?.url).toMatch(new RegExp(`/learnings\\?v=${id}$`));
    expect(destination?.label).toBe('Learning · Join a pod');
    expect(shareCampaignFor('TUTORIAL')).toMatchObject({ name: 'Learning Shares', utm_campaign: 'learning_shares' });
  });

  it('mints nothing for a draft, an unknown id or a malformed one', async () => {
    const draft = await tutorial({ status: 'DRAFT' });
    expect(await resolveShareDestination('TUTORIAL', draft.id)).toBeNull();
    expect(await resolveShareDestination('TUTORIAL', newId())).toBeNull();
    expect(await resolveShareDestination('TUTORIAL', 'nope')).toBeNull();
  });
});

describe('the card', () => {
  it('shows the video\'s own title, description and cover, at its own address', async () => {
    const { id } = await tutorial({ title: 'Join a pod', description: 'Two taps.', thumbnail_url: 'https://ik.imagekit.io/duncit/c.jpg' });
    expect(await linkPreviewService.resolve('TUTORIAL', id, null)).toEqual({
      title: 'Join a pod',
      description: 'Two taps.',
      image_url: 'https://ik.imagekit.io/duncit/c.jpg',
      canonical_path: `/learnings?v=${id}`,
    });
  });

  it('cuts a still from the video when Support chose no cover', async () => {
    const { id } = await tutorial();
    expect((await linkPreviewService.resolve('TUTORIAL', id, null))?.image_url).toBe(`${VIDEO}/ik-thumbnail.jpg`);
    const onVps = await tutorial({ video_url: 'https://server.duncit.test/media/a.mp4' });
    expect((await linkPreviewService.resolve('TUTORIAL', onVps.id, null))?.image_url).toBeNull();
  });

  it('is empty for a draft, so the link falls back to the default card', async () => {
    const draft = await tutorial({ status: 'DRAFT' });
    expect(await linkPreviewService.resolve('TUTORIAL', draft.id, null)).toBeNull();
    expect(await linkPreviewService.resolve('TUTORIAL', 'nope', null)).toBeNull();
  });

  it('describes a short link that points at the video, and nothing when none is named', async () => {
    const { id } = await tutorial({ title: 'Join a pod', thumbnail_url: 'https://ik.imagekit.io/duncit/c.jpg' });
    const card = await cardForLink({ destination_url: `https://mweb.duncit.test/learnings?v=${id}` }, { readPage: false });
    expect(card).toMatchObject({ title: 'Join a pod', large_image: true, image_url: 'https://ik.imagekit.io/duncit/c.jpg' });
    expect(await cardForLink({ destination_url: 'https://mweb.duncit.test/learnings' }, { readPage: false })).toBeNull();
    expect(await cardForLink({ destination_url: 'not a url' }, { readPage: false })).toBeNull();
  });
});

describe('reporting a video', () => {
  beforeEach(async () => {
    await reportCategoryService.seedDefaults();
  });

  const file = async (id: string, ctx = memberCtx()) => {
    const [category] = await reportCategoryService.listActive();
    return Mutation.reportTutorial({}, { tutorial_id: id, reason: category.key, details: 'Wrong steps' }, ctx);
  };

  it('files it with the video\'s own words and puts it back to draft on take-down', async () => {
    const { id } = await tutorial({ title: 'Join a pod', description: 'Two taps.', thumbnail_url: 'https://ik.imagekit.io/duncit/c.jpg' });
    const receipt = await file(id);
    expect(receipt.report_no).toMatch(/^RPT-/);
    const report = await contentReportResolvers.Query.contentReport({}, { id: receipt.id }, legalCtx());
    expect(report).toMatchObject({
      target_type: 'TUTORIAL',
      target_caption: 'Join a pod\nTwo taps.',
      target_preview_url: 'https://ik.imagekit.io/duncit/c.jpg',
      target_live: true,
    });
    const taken = await Mutation.takeDownReportedContent({}, { id: receipt.id, note: 'Outdated' }, legalCtx());
    expect(taken).toMatchObject({ status: 'ACTIONED', target_live: false });
    expect((await TutorialModel.findById(id))?.status).toBe('DRAFT');
  });

  it('refuses a repeat while the first is open, a draft, and any report while reporting is off', async () => {
    const { id } = await tutorial();
    const reporter = memberCtx();
    await file(id, reporter);
    expect((await refusal(() => file(id, reporter))).extensions.code).toBe('REPORT_ALREADY_PENDING');
    const draft = await tutorial({ status: 'DRAFT' });
    expect((await refusal(() => file(draft.id))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => file('nope'))).extensions.code).toBe('NOT_FOUND');
    await changeSettings({ allow_report: false });
    expect((await refusal(() => file(id))).extensions.code).toBe('FORBIDDEN');
  });

  it('refuses to take down a video that is already down', async () => {
    const { id } = await tutorial();
    const receipt = await file(id);
    await TutorialModel.updateOne({ _id: id }, { $set: { status: 'DRAFT' } });
    expect((await refusal(() => Mutation.takeDownReportedContent({}, { id: receipt.id }, legalCtx()))).extensions.code).toBe('CONFLICT');
  });
});

describe('the member mutations', () => {
  // Tutorials is on, as seeded, so a visitor meets the sign-in check rather than the switch.
  beforeEach(enableSupport);

  it('act as the signed-in member and refuse a visitor', async () => {
    const { id } = await tutorial();
    const visitor = makeContext(null);
    const { Mutation: M } = tutorialResolvers;
    const refused = await Promise.all(
      [
        () => M.toggleTutorialSave({}, { tutorial_id: id }, visitor),
        () => M.rateTutorial({}, { tutorial_id: id, helpful: true }, visitor),
        () => M.recordTutorialPlay({}, { tutorial_id: id }, visitor),
        () => M.recordTutorialShare({}, { tutorial_id: id }, visitor),
        () => M.downloadTutorial({}, { tutorial_id: id }, visitor),
      ].map(refusal)
    );
    expect(refused.map((error) => error.extensions.code)).toEqual(refused.map(() => 'UNAUTHENTICATED'));
    const ctx = memberCtx();
    expect(await M.toggleTutorialSave({}, { tutorial_id: id }, ctx)).toMatchObject({ saved: true });
    expect(await M.rateTutorial({}, { tutorial_id: id }, ctx)).toMatchObject({ helpful: null });
    expect(await M.recordTutorialPlay({}, { tutorial_id: id }, ctx)).toMatchObject({ count: 1 });
    expect(await M.recordTutorialShare({}, { tutorial_id: id }, ctx)).toMatchObject({ count: 1 });
    expect(await M.markTutorialWatched({}, { tutorial_id: id, manual: true }, ctx)).toMatchObject({ view_count: 1 });
    expect((await refusal(() => M.setTutorialStatus({}, { tutorial_id: id, status: 'DRAFT' }, ctx))).extensions.code).toBe('FORBIDDEN');
    expect(await M.setTutorialStatus({}, { tutorial_id: id, status: 'DRAFT' }, makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] }))).toMatchObject({ status: 'DRAFT' });
  });
});
