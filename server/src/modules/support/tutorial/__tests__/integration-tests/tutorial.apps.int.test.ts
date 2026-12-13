/**
 * Learnings on duncit.com/apps: tagged with the apps they belong to, written
 * from the Website portal as well as Support, captioned when the video
 * changes, and their comments readable without signing in.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { VideoCaptionModel } from '@modules/content/videoCaption/videoCaption.model';
import { TutorialModel, TutorialTopicModel } from '../../tutorial.model';
import { toTutorialPub } from '../../tutorial.mappers';
import { tutorialResolvers } from '../../tutorial.resolver';
import { TutorialCommentModel } from '../../tutorialEngagement.model';
import type { ITutorial } from '../../tutorial.model';
import { VIDEO, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const website = (id = newId()) => makeContext({ id, roles: ['WEBSITE_MANAGER'] });
const support = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });
const OTHER_VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join-v2.mp4';

const input = (over: Record<string, unknown> = {}) => ({ title: 'Open your venue', topic: 'joining', language: 'en', video_url: VIDEO, ...over });

beforeAll(async () => {
  await VideoCaptionModel.createIndexes();
});

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
  await TutorialTopicModel.create({ key: 'joining', label: 'Joining pods' });
});

describe('the apps a learning is listed under', () => {
  it('are saved lower-cased and once each, and start empty when none are sent', async () => {
    const tagged = await Mutation.createTutorial({}, { input: input({ apps: [' Venue', 'venue', 'host'] }) }, website());
    expect(tagged.apps).toEqual(['venue', 'host']);
    const untagged = await Mutation.createTutorial({}, { input: input() }, support());
    expect(untagged.apps).toEqual([]);
  });

  it('refuses an app that is not on duncit.com/apps', async () => {
    const error = await refusal(() => Mutation.createTutorial({}, { input: input({ apps: ['crm'] }) }, website()));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', errors: ['Pick the apps from the list'] });
  });

  it('are kept when an older Support portal saves without them, and replaced when sent', async () => {
    const { id } = await tutorial({ apps: ['club'] });
    const kept = await Mutation.updateTutorial({}, { tutorial_id: id, input: input({ title: 'Renamed' }) }, support());
    expect(kept).toMatchObject({ title: 'Renamed', apps: ['club'] });
    const cleared = await Mutation.updateTutorial({}, { tutorial_id: id, input: input({ apps: [] }) }, website());
    expect(cleared.apps).toEqual([]);
  });

  it('read as none on a row written before the field', () => {
    const legacy = { _id: newId(), title: 't', topic: 'joining', language: 'en', video_url: VIDEO, status: 'DRAFT' } as unknown as ITutorial;
    expect(toTutorialPub(legacy).apps).toEqual([]);
  });

  it('narrow the member feed and the Support table to one app', async () => {
    await tutorial({ title: 'Venue video', apps: ['venue'] });
    await tutorial({ title: 'Untagged' });
    const ctx = makeContext({ id: newId(), roles: ['USER'] });
    const feed = await Query.tutorials({}, { app: ' venue ' }, ctx);
    expect(feed.rows.map((row) => row.title)).toEqual(['Venue video']);
    expect((await Query.tutorials({}, { app: '  ' }, ctx)).total).toBe(2);
    const table = await Query.tutorialsTable({}, { query: { filters: [{ field: 'apps', op: 'eq', value: 'venue' }] } }, website());
    expect(table.rows.map((row) => row.title)).toEqual(['Venue video']);
  });
});

describe('captions follow the video', () => {
  it('are asked for when a learning is created, by its author and in its language', async () => {
    const author = website();
    const created = await Mutation.createTutorial({}, { input: input({ language: 'hi' }) }, author);
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ source_id: `TUTORIAL:${created.id}`, requested_by: author.user?.id, options: { task: 'TRANSCRIBE', language: 'hi' } })
    );
  });

  it('are asked for again only when an edit changes the video', async () => {
    const { id } = await tutorial();
    await Mutation.updateTutorial({}, { tutorial_id: id, input: input({ title: 'Same video' }) }, support());
    expect(enqueue).not.toHaveBeenCalled();
    await Mutation.updateTutorial({}, { tutorial_id: id, input: input({ video_url: OTHER_VIDEO }) }, support());
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ media: { kind: 'MEDIA_URL', value: OTHER_VIDEO } }));
  });

  it('never fail the save when they cannot be asked for', async () => {
    enqueue.mockRejectedValueOnce(new Error('Too many recordings are waiting to be transcribed.'));
    const created = await Mutation.createTutorial({}, { input: input() }, support());
    expect(created.id).toBeTruthy();
    expect(await VideoCaptionModel.countDocuments({ owner_id: created.id, status: 'FAILED' })).toBe(2);
  });

  it('go when the learning is deleted', async () => {
    const { id } = await tutorial();
    await VideoCaptionModel.create({ owner_kind: 'TUTORIAL', owner_id: id, language: 'en' });
    await VideoCaptionModel.create({ owner_kind: 'APP_PROMO', owner_id: 'venue', language: 'en' });
    expect(await Mutation.deleteTutorial({}, { tutorial_id: id }, website())).toBe(true);
    expect(await VideoCaptionModel.find().distinct('owner_id')).toEqual(['venue']);
  });
});

describe('the Website portal’s seat', () => {
  it('writes, publishes, lists and deletes learnings', async () => {
    const created = await Mutation.createTutorial({}, { input: input() }, website());
    expect((await Mutation.setTutorialStatus({}, { tutorial_id: created.id, status: 'PUBLISHED' }, website())).status).toBe('PUBLISHED');
    expect((await Query.tutorialsTable({}, {}, website())).total).toBe(1);
    expect(await Query.tutorialTopics({}, { include_inactive: true }, website())).toHaveLength(1);
    expect(await Mutation.deleteTutorial({}, { tutorial_id: created.id }, website())).toBe(true);
  });

  it('does not run Learnings itself: topics, settings, insights and the dashboard stay Support’s', async () => {
    const ctx = website();
    const refused = [
      () => Query.tutorialTopicsTable({}, {}, ctx),
      () => Query.tutorialSettings({}, {}, ctx),
      () => Query.tutorialInsights({}, { from: '2026-12-01', to: '2026-12-02' }, ctx),
      () => Query.tutorialStats({}, {}, ctx),
      () => Mutation.updateTutorialSettings({}, { input: {} }, ctx),
      () => Mutation.createTutorialTopic({}, { input: { key: 'k', label: 'K' } }, ctx),
      () => Mutation.updateTutorialTopic({}, { topic_id: newId(), input: { key: 'k', label: 'K' } }, ctx),
      () => Mutation.deleteTutorialTopic({}, { topic_id: newId() }, ctx),
    ];
    for (const run of refused) expect((await refusal(run)).extensions.code).toBe('FORBIDDEN');
  });
});

describe('comments on duncit.com', () => {
  it('are readable without signing in on a published learning, none marked as the visitor’s', async () => {
    const { doc, id } = await tutorial();
    const author = newId();
    await TutorialCommentModel.create({ tutorial_id: doc._id, user_id: author, text: 'Helpful!' });
    const page = await Query.tutorialComments({}, { tutorial_id: id }, makeContext());
    expect(page.rows.map((row) => [row.text, row.is_mine])).toEqual([['Helpful!', false]]);
    const own = await Query.tutorialComments({}, { tutorial_id: id }, makeContext({ id: author, roles: ['USER'] }));
    expect(own.rows[0].is_mine).toBe(true);
  });

  it('stay hidden on a draft', async () => {
    const { id } = await tutorial({ status: 'DRAFT' });
    expect((await refusal(() => Query.tutorialComments({}, { tutorial_id: id }, makeContext()))).extensions.code).toBe('NOT_FOUND');
  });
});
