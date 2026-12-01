import fs from 'node:fs';
import path from 'node:path';
import { storeManagedUpload } from '@modules/platform/uploadedFile/uploadedFile.store';
import { SocialScheduledPostModel } from '@modules/crm/marketing/social/social.publish.model';
import { socialPublishService } from '@modules/crm/marketing/social/social.publish.service';
import { TutorialModel, TutorialTopicModel } from '@modules/support/tutorial/tutorial.model';
import { tutorialService } from '@modules/support/tutorial/tutorial.service';
import { SimulatorPublicationModel, type ISimulatorPublication } from '../../publish/simulatorPublication.model';
import { simulatorPublicationService } from '../../publish/simulatorPublication.service';
import { SimulatorRecordingModel } from '../../recordings/simulatorRecording.model';
import { SimulatorRenderModel, type ISimulatorRender } from '../../renders/simulatorRender.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { actor, admin, asAi, events, newId, recording, refusal, settings, useMediaDirs } from '../support/simulator.studio-support';

jest.mock('@modules/platform/uploadedFile/uploadedFile.store', () => ({ ...jest.requireActual('@modules/platform/uploadedFile/uploadedFile.store'), storeManagedUpload: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.publish.service', () => ({ socialPublishService: { create: jest.fn() } }));

const store = storeManagedUpload as jest.Mock;
const social = socialPublishService.create as jest.Mock;
const person = actor();
const publisher = actor({ plus: ['simulator.video.publish'] });
const dirs = useMediaDirs();

interface Stored {
  filePath: string;
  fileName: string;
}
const spools: string[] = [];

beforeEach(async () => {
  clearSimulatorSettings();
  spools.length = 0;
  store.mockReset().mockImplementation(async ({ filePath, fileName }: Stored) => {
    spools.push(`${filePath}=${fs.readFileSync(filePath, 'utf8')}`);
    return { public_url: `https://ik.imagekit.io/duncit/${fileName}` };
  });
  social.mockReset();
  await TutorialTopicModel.create({ key: 'getting-started', label: 'Getting started', sort_order: 2 });
  fs.writeFileSync(path.join(dirs.privateDir, 'v.mp4'), 'mp4');
  fs.writeFileSync(path.join(dirs.privateDir, 'v.jpg'), 'jpg');
});

async function rendered(over: Partial<ISimulatorRender> = {}, privacy: 'APPROVED' | 'PENDING' = 'APPROVED', owner = person): Promise<ISimulatorRender> {
  const source = await recording(owner, { privacy_status: privacy });
  return SimulatorRenderModel.create({
    project_id: newId(),
    revision: 1,
    owner_id: owner.id,
    status: 'COMPLETED',
    width: 1080,
    height: 1920,
    fps: 30,
    idempotency_key: newId(),
    run_after: new Date(),
    timeline: { clips: [{ recording_id: String(source._id) }, { recording_id: String(source._id) }] },
    duration_ms: 61_400,
    codec: 'h264',
    file_id: 'vps-private:v.mp4',
    poster_file_id: 'vps-private:v.jpg',
    ...over,
  });
}

const draft = (render: ISimulatorRender, over: Record<string, unknown> = {}) => ({
  target: 'LEARNINGS',
  render_id: String(render._id),
  title: 'How to: join a pod!',
  description: 'Two minutes on joining.',
  topic: 'getting-started',
  caption: 'Join a pod today',
  sort_order: 4,
  ...over,
});

async function drafted(over: Record<string, unknown> = {}, who = person, renderOver: Partial<ISimulatorRender> = {}) {
  return simulatorPublicationService.create(draft(await rendered(renderOver, 'APPROVED', who), over), who);
}

async function approved(over: Record<string, unknown> = {}) {
  const made = await drafted(over);
  await simulatorPublicationService.submit(made.id, person);
  return simulatorPublicationService.review(made.id, { decision: 'APPROVED', note: 'Good' }, publisher);
}

async function published(over: Record<string, unknown> = {}) {
  const { id } = await approved(over);
  return simulatorPublicationService.publish(id, publisher);
}

const load = async (id: string): Promise<ISimulatorPublication> => (await SimulatorPublicationModel.findById(id)) as ISimulatorPublication;

describe('a draft', () => {
  it('is made of a render of one’s own that is done', async () => {
    const made = await drafted();
    expect(made).toMatchObject({ status: 'DRAFT', version: 1, duration_ms: 61_400, requested_by_id: person.id, requested_kind: 'HUMAN', reviewer_name: '', reviewed_at: null, published_at: null, video_url: '', language: 'en' });
    expect((await events({ type: 'DRAFT_CREATED' }))[0]).toMatchObject({ category: 'PUBLISHING', actor_id: person.id, project_id: made.project_id });
    expect(await refusal(drafted({}, person, { status: 'RENDERING' }))).toMatchObject({ reason: 'NOT_READY' });
    const theirs = await rendered({}, 'APPROVED', actor());
    expect(await refusal(simulatorPublicationService.create(draft(theirs), person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(drafted({ title: 'ab' }))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('is seen by who made it, by publishers and by administrators', async () => {
    const { id } = await drafted();
    const other = actor();
    expect(await refusal(simulatorPublicationService.get(id, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorPublicationService.check(id, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorPublicationService.submit(id, other))).toMatchObject({ code: 'NOT_FOUND' });
    for (const who of [person, publisher, admin()]) expect(await simulatorPublicationService.get(id, who)).toMatchObject({ id });
    expect((await simulatorPublicationService.table(null, other)).total).toBe(0);
    for (const who of [person, publisher, admin()]) expect((await simulatorPublicationService.table({ search: 'join' }, who)).total).toBe(1);
    expect(await refusal(simulatorPublicationService.get(newId(), person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorPublicationService.get('x', person))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('offers Support’s own topics that are in use, in their order', async () => {
    await TutorialTopicModel.create({ key: 'hosting', label: 'Hosting', sort_order: 1 });
    await TutorialTopicModel.create({ key: 'old', label: 'Old', sort_order: 0, is_active: false });
    expect(await simulatorPublicationService.topics()).toEqual([{ key: 'hosting', label: 'Hosting' }, { key: 'getting-started', label: 'Getting started' }]);
  });
});

describe('readiness', () => {
  const missing = async (made: { id: string }) => {
    const { ready, checks } = await simulatorPublicationService.check(made.id, person);
    const keys = checks.filter((entry) => !entry.ok).map((entry) => entry.key);
    expect(ready).toBe(keys.length === 0);
    return keys;
  };

  it('is everything a learning needs', async () => {
    expect(await missing(await drafted())).toEqual([]);
    expect(await missing(await drafted({ description: '', topic: '' }))).toEqual(['TOPIC', 'DESCRIPTION']);
    expect(await missing(await drafted({ topic: 'no-such-topic' }))).toEqual(['TOPIC']);
    expect(await missing(await drafted({}, person, { duration_ms: 900_000 }))).toEqual([]);
    expect(await missing(await drafted({}, person, { duration_ms: 900_001 }))).toEqual(['LENGTH']);
    expect(await missing(await drafted({}, person, { codec: 'vp9' }))).toEqual(['RENDERED']);
    expect(await missing(await drafted({}, person, { file_id: '' }))).toEqual(['RENDERED']);
    const short = await drafted();
    await SimulatorPublicationModel.updateOne({ _id: short.id }, { title: 'ab' });
    expect(await missing(short)).toEqual(['TITLE']);
    await settings({ publishing: { learnings_enabled: false } });
    expect(await missing(await drafted())).toEqual(['LEARNINGS_ENABLED']);
  });

  it('is everything a social draft needs', async () => {
    expect(await missing(await drafted({ target: 'SOCIAL', topic: '', description: '' }))).toEqual([]);
    expect(await missing(await drafted({ target: 'SOCIAL', caption: '' }))).toEqual(['CAPTION']);
    await settings({ publishing: { social_enabled: false } });
    expect(await missing(await drafted({ target: 'SOCIAL' }))).toEqual(['SOCIAL_ENABLED']);
  });

  it('needs every recording in the video to have been reviewed', async () => {
    const pending = await simulatorPublicationService.create(draft(await rendered({}, 'PENDING')), person);
    expect(await missing(pending)).toEqual(['PRIVACY_REVIEWED']);
    const one = await recording(person, { privacy_status: 'APPROVED' });
    const two = await recording(person, { privacy_status: 'REJECTED' });
    const clips = [one, two].map((entry) => ({ recording_id: String(entry._id) }));
    expect(await missing(await drafted({}, person, { timeline: { clips } }))).toEqual(['PRIVACY_REVIEWED']);
    await SimulatorRecordingModel.updateOne({ _id: two._id }, { privacy_status: 'APPROVED' });
    expect(await missing(await drafted({}, person, { timeline: { clips } }))).toEqual([]);
    expect(await missing(await drafted({}, person, { timeline: { clips: [] } }))).toEqual(['PRIVACY_REVIEWED']);
  });

  it('is lost with the render', async () => {
    const made = await drafted();
    await SimulatorRenderModel.deleteMany({});
    expect(await missing(made)).toEqual(['RENDERED', 'PRIVACY_REVIEWED', 'LENGTH']);
  });
});

describe('approval', () => {
  it('is asked for once everything checkable is right', async () => {
    const unready = await drafted({ description: '' });
    expect(await refusal(simulatorPublicationService.submit(unready.id, person))).toMatchObject({ reason: 'NOT_READY', message: expect.stringContaining('DESCRIPTION') });
    const { id } = await drafted();
    expect(await simulatorPublicationService.submit(id, person)).toMatchObject({ status: 'IN_REVIEW' });
    expect(await refusal(simulatorPublicationService.submit(id, person))).toMatchObject({ reason: 'NOT_A_DRAFT' });
  });

  it('is another person’s decision', async () => {
    const own = await drafted({}, publisher);
    await simulatorPublicationService.submit(own.id, publisher);
    expect(await refusal(simulatorPublicationService.review(own.id, { decision: 'APPROVED' }, publisher))).toMatchObject({ code: 'FORBIDDEN', reason: 'OWN_REQUEST' });
    expect(await simulatorPublicationService.review(own.id, { decision: 'APPROVED' }, admin())).toMatchObject({ status: 'APPROVED', reviewed_at: expect.any(String) });
    await settings({ publishing: { separate_approver: false } });
    const again = await drafted({}, publisher);
    await simulatorPublicationService.submit(again.id, publisher);
    expect(await simulatorPublicationService.review(again.id, { decision: 'APPROVED' }, publisher)).toMatchObject({ status: 'APPROVED' });
  });

  it('is the Super Admin’s own when there is nobody else, but not an AI’s acting for them', async () => {
    const owner = actor({ roles: ['SUPER_ADMIN'], plus: ['simulator.video.publish'] });
    const own = await drafted({}, owner);
    await simulatorPublicationService.submit(own.id, owner);
    expect(await refusal(simulatorPublicationService.review(own.id, { decision: 'APPROVED' }, asAi(owner)))).toMatchObject({ reason: 'HUMAN_ONLY' });
    expect(await simulatorPublicationService.review(own.id, { decision: 'APPROVED' }, owner)).toMatchObject({ status: 'APPROVED' });
  });

  it('is never an AI’s, though a person may approve what their AI asked for', async () => {
    const ai = asAi(publisher);
    const made = await drafted({}, ai);
    expect(made.requested_kind).toBe('AI');
    await simulatorPublicationService.submit(made.id, ai);
    expect(await refusal(simulatorPublicationService.review(made.id, { decision: 'APPROVED' }, ai))).toMatchObject({ code: 'FORBIDDEN', reason: 'HUMAN_ONLY' });
    expect(await refusal(simulatorPublicationService.review(made.id, { decision: 'APPROVED' }, asAi(admin())))).toMatchObject({ reason: 'HUMAN_ONLY' });
    expect((await load(made.id)).status).toBe('IN_REVIEW');
    expect(await simulatorPublicationService.review(made.id, { decision: 'APPROVED' }, publisher)).toMatchObject({ status: 'APPROVED' });
  });

  it('sends it back with a note, and it may be asked for again', async () => {
    const { id } = await drafted();
    await simulatorPublicationService.submit(id, person);
    expect(await simulatorPublicationService.review(id, { decision: 'REJECTED', note: 'Blur the name' }, publisher)).toMatchObject({ status: 'REJECTED', review_note: 'Blur the name' });
    expect((await events({ type: 'REJECTED' }))[0]).toMatchObject({ result: 'DENIED' });
    expect(await refusal(simulatorPublicationService.review(id, { decision: 'APPROVED' }, publisher))).toMatchObject({ reason: 'NOT_IN_REVIEW' });
    expect(await simulatorPublicationService.submit(id, person)).toMatchObject({ status: 'IN_REVIEW', review_note: '', reviewed_at: null });
    expect((await load(id)).reviewer_id).toBe('');
    expect(await refusal(simulatorPublicationService.review(id, { decision: 'MAYBE' }, publisher))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('publishing a learning', () => {
  it('puts a public copy in Support Learnings, and is PUBLISHED once Support has it', async () => {
    const made = await published();
    expect(made).toMatchObject({ status: 'PUBLISHED', video_url: 'https://ik.imagekit.io/duncit/How-to-join-a-pod.mp4', thumbnail_url: 'https://ik.imagekit.io/duncit/How-to-join-a-pod.jpg', published_at: expect.any(String) });
    expect(await TutorialModel.findById(made.tutorial_id).lean()).toMatchObject({ title: 'How to: join a pod!', topic: 'getting-started', language: 'en', video_url: made.video_url, duration_sec: 61, status: 'PUBLISHED', sort_order: 4 });
    expect(store.mock.calls[0][0]).toMatchObject({ mimeType: 'video/mp4', visibility: 'PUBLIC', surface: 'PORTALS', userId: publisher.id, folder: expect.stringContaining('simulator'), meta: { origin: 'simulator' } });
    expect(store.mock.calls[1][0]).toMatchObject({ mimeType: 'image/jpeg' });
    expect(spools.map((entry) => entry.split('=')[1])).toEqual(['mp4', 'jpg']);
    // The private original stays, and the spooled copy does not.
    expect(fs.existsSync(path.join(dirs.privateDir, 'v.mp4'))).toBe(true);
    expect(spools.some((entry) => fs.existsSync(path.dirname(entry.split('=')[0])))).toBe(false);
    expect((await events({ type: 'PUBLISHED' }))[0]).toMatchObject({ actor_id: publisher.id, result: 'OK' });
    expect((await load(made.id)).published_by_id).toBe(publisher.id);
  });

  it('has a file name even when the title leaves none', async () => {
    expect((await published({ title: 'जुड़ें' })).video_url).toMatch(/\/video\.mp4$/);
  });

  it.each(['DRAFT', 'IN_REVIEW', 'REJECTED', 'PUBLISHED', 'UNPUBLISHED', 'REPLACED'])('is refused from %s', async (status) => {
    const { id } = await approved();
    await SimulatorPublicationModel.updateOne({ _id: id }, { status });
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_APPROVED' });
    expect(store).not.toHaveBeenCalled();
  });

  it('is refused when nobody approved it, whatever its status says', async () => {
    const { id } = await drafted();
    await SimulatorPublicationModel.updateOne({ _id: id }, { status: 'FAILED' });
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_APPROVED' });
  });

  it('is checked again at the last moment', async () => {
    const { id } = await approved();
    await SimulatorRecordingModel.updateMany({}, { privacy_status: 'REJECTED' });
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_READY', message: expect.stringContaining('PRIVACY_REVIEWED') });
    expect((await load(id)).status).toBe('APPROVED');
  });

  it('is free again only when whoever was sending it has been silent for ten minutes', async () => {
    const { id } = await approved();
    const since = (minutes: number) =>
      SimulatorPublicationModel.collection.updateOne({ title: 'How to: join a pod!' }, { $set: { status: 'PUBLISHING', updated_at: new Date(Date.now() - minutes * 60_000) } });
    await since(9);
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ code: 'CONFLICT', reason: 'PUBLISHING' });
    expect(store).not.toHaveBeenCalled();
    await since(11);
    expect(await simulatorPublicationService.publish(id, publisher)).toMatchObject({ status: 'PUBLISHED' });
  });

  it('shows that it is being sent', async () => {
    const { id } = await approved();
    const seen: string[] = [];
    store.mockImplementation(async ({ fileName }: Stored) => {
      seen.push((await load(id)).status);
      return { public_url: `https://ik.imagekit.io/duncit/${fileName}` };
    });
    await simulatorPublicationService.publish(id, publisher);
    expect(seen).toEqual(['PUBLISHING', 'PUBLISHING']);
  });

  it('goes out once for two clicks', async () => {
    const { id } = await approved();
    const results = await Promise.allSettled([simulatorPublicationService.publish(id, publisher), simulatorPublicationService.publish(id, publisher)]);
    expect(results.filter((entry) => entry.status === 'fulfilled')).toHaveLength(1);
    expect(await refusal(Promise.reject((results.find((entry) => entry.status === 'rejected') as PromiseRejectedResult).reason))).toMatchObject({ reason: 'PUBLISHING' });
    expect(await TutorialModel.countDocuments()).toBe(1);
    expect(store).toHaveBeenCalledTimes(2);
  });

  it('is refused when its render went away as it was sent', async () => {
    const { id } = await approved();
    const real = SimulatorRenderModel.findById.bind(SimulatorRenderModel);
    const gone = jest.spyOn(SimulatorRenderModel, 'findById').mockImplementationOnce(real as never).mockResolvedValueOnce(null as never);
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ code: 'NOT_FOUND' });
    gone.mockRestore();
    expect(store).not.toHaveBeenCalled();
    expect((await load(id)).status).toBe('FAILED');
  });
});

describe('a destination that does not confirm', () => {
  it('leaves the video FAILED, and it can be sent again without a second copy', async () => {
    const { id } = await approved();
    const create = jest.spyOn(tutorialService, 'create').mockResolvedValueOnce({ id: newId() } as never);
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_CONFIRMED' });
    expect(await load(id)).toMatchObject({ status: 'FAILED', error_code: 'PUBLISH_FAILED', error_message: 'Support Learnings did not confirm the video.', tutorial_id: '' });
    expect((await events({ type: 'PUBLISH_FAILED' }))[0]).toMatchObject({ result: 'FAILED', error_code: 'PUBLISH_FAILED' });
    create.mockRestore();
    expect(await simulatorPublicationService.publish(id, publisher)).toMatchObject({ status: 'PUBLISHED', error_code: '', error_message: '' });
    expect(store).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['is still a draft there', { status: 'DRAFT' }],
    ['has another video', { status: 'PUBLISHED', video_url: 'https://ik.imagekit.io/duncit/other.mp4' }],
  ])('fails when the learning %s', async (_name, found) => {
    const { id } = await approved();
    const read = jest.spyOn(TutorialModel, 'findById').mockReturnValueOnce({ lean: async () => found } as never);
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_CONFIRMED' });
    read.mockRestore();
    expect((await load(id)).status).toBe('FAILED');
  });

  it('fails, naming no path, when the finished file is gone', async () => {
    const { id } = await approved();
    fs.rmSync(path.join(dirs.privateDir, 'v.mp4'));
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'MEDIA_GONE' });
    expect((await load(id)).error_message).not.toContain(dirs.root);
  });

  it('fails when the store kept no public copy, or refused without a word', async () => {
    const { id } = await approved();
    store.mockResolvedValueOnce({ public_url: null });
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NO_PUBLIC_COPY' });
    store.mockRejectedValueOnce('no words');
    await expect(simulatorPublicationService.publish(id, publisher)).rejects.toBe('no words');
    expect((await load(id)).error_message).toBe('The destination refused the video');
  });

  it('fails when Support’s own rules refuse it', async () => {
    const { id } = await approved();
    store.mockImplementation(async ({ fileName }: Stored) => ({ public_url: `http://insecure.example/${fileName}` }));
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await TutorialModel.countDocuments()).toBe(0);
  });
});

describe('a new version', () => {
  it('takes the place of the learning it replaces, under the next number', async () => {
    const first = await published();
    const second = await published({ replaces_id: first.id, title: 'How to join, again' });
    expect(second).toMatchObject({ version: 2, replaces_id: first.id, tutorial_id: first.tutorial_id, status: 'PUBLISHED' });
    expect((await load(first.id)).status).toBe('REPLACED');
    expect(await TutorialModel.countDocuments()).toBe(1);
    expect(await TutorialModel.findById(first.tutorial_id).lean()).toMatchObject({ title: 'How to join, again', video_url: second.video_url });
    expect(await refusal(simulatorPublicationService.unpublish(first.id, publisher))).toMatchObject({ reason: 'NOT_PUBLISHED' });
  });

  it('is a learning of its own when the one before it never had one', async () => {
    const first = await published();
    const next = await approved({ replaces_id: first.id });
    await SimulatorPublicationModel.updateOne({ _id: first.id }, { tutorial_id: '' });
    const made = await simulatorPublicationService.publish(next.id, publisher);
    expect(made.tutorial_id).not.toBe(first.tutorial_id);
    expect((await load(first.id)).status).toBe('REPLACED');
  });

  it('is refused for what is not published, or for another destination', async () => {
    const unpublished = await drafted();
    expect(await refusal(drafted({ replaces_id: unpublished.id }))).toMatchObject({ field: 'replaces_id' });
    const first = await published();
    expect(await refusal(drafted({ target: 'SOCIAL', replaces_id: first.id }))).toMatchObject({ field: 'replaces_id' });
  });

  it('fails when the one it replaces was taken down meanwhile', async () => {
    const first = await published();
    const next = await approved({ replaces_id: first.id });
    await simulatorPublicationService.unpublish(first.id, publisher);
    expect(await refusal(simulatorPublicationService.publish(next.id, publisher))).toMatchObject({ field: 'replaces_id' });
    expect((await load(next.id)).status).toBe('FAILED');
  });
});

describe('handing over to Marketing', () => {
  it('makes a draft there that still needs approval, and posts nothing', async () => {
    social.mockImplementation(async () => {
      const _id = newId();
      await SocialScheduledPostModel.collection.insertOne({ _id: new SocialScheduledPostModel.base.Types.ObjectId(_id) });
      return { id: _id };
    });
    const made = await published({ target: 'SOCIAL' });
    expect(made).toMatchObject({ status: 'HANDED_OVER', social_post_id: expect.stringMatching(/^[a-f0-9]{24}$/), tutorial_id: '' });
    expect(social).toHaveBeenCalledWith(
      {
        text: 'Join a pod today',
        media: [{ url: made.video_url, type: 'VIDEO', width: 1080, height: 1920, duration_s: 61 }],
        account_ids: [],
        mode: 'DRAFT',
        needs_approval: true,
      },
      publisher.id
    );
    expect(await TutorialModel.countDocuments()).toBe(0);
    expect(await refusal(simulatorPublicationService.publish(made.id, publisher))).toMatchObject({ reason: 'NOT_APPROVED' });
  });

  it('fails when the calendar does not have the draft', async () => {
    social.mockResolvedValue({ id: newId() });
    const { id } = await approved({ target: 'SOCIAL' });
    expect(await refusal(simulatorPublicationService.publish(id, publisher))).toMatchObject({ reason: 'NOT_CONFIRMED' });
    expect(await load(id)).toMatchObject({ status: 'FAILED', social_post_id: '' });
  });
});

describe('unpublishing', () => {
  it('takes the learning out of sight and keeps its row and its file', async () => {
    const made = await published();
    expect(await refusal(simulatorPublicationService.unpublish(made.id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await simulatorPublicationService.unpublish(made.id, publisher)).toMatchObject({ status: 'UNPUBLISHED', video_url: made.video_url });
    expect(await TutorialModel.findById(made.tutorial_id).lean()).toMatchObject({ status: 'DRAFT', video_url: made.video_url });
    expect((await events({ type: 'UNPUBLISHED' }))[0]).toMatchObject({ actor_id: publisher.id });
    expect(await refusal(simulatorPublicationService.unpublish(made.id, publisher))).toMatchObject({ reason: 'NOT_PUBLISHED' });
  });
});
