/**
 * A learning spoken in more than one language: the same recording again, kept
 * beside the video, so the apps can change the language at the playhead.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { TutorialModel, TutorialTopicModel, type ITutorial } from '../../tutorial.model';
import { toTutorialPub } from '../../tutorial.mappers';
import { tutorialResolvers } from '../../tutorial.resolver';
import { assertTutorialRules } from '../../tutorial.rules';
import { tutorialSettingsService } from '../../tutorialSettings.service';
import { VIDEO, changeSettings, newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const support = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });
const member = () => makeContext({ id: newId(), roles: ['USER'] });
const HINDI_VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join-hi.mp4';
const NEW_VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join-v2.mp4';
const hindi = (over: Record<string, unknown> = {}) => ({ language: 'hi', video_url: HINDI_VIDEO, duration_sec: 60, ...over });
const input = (over: Record<string, unknown> = {}) => ({ title: 'Join a pod', topic: 'joining', language: 'en', video_url: VIDEO, duration_sec: 60, ...over });
const create = (over: Record<string, unknown> = {}) => Mutation.createTutorial({}, { input: input(over) }, support());
const update = (id: string, over: Record<string, unknown> = {}) => Mutation.updateTutorial({}, { tutorial_id: id, input: input(over) }, support());

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
  await TutorialTopicModel.create({ key: 'joining', label: 'Joining pods' });
});

describe('a learning’s other languages', () => {
  it('are saved with the video and start empty when none are sent', async () => {
    expect((await create({ audio_versions: [hindi()] })).audio_versions).toEqual([hindi()]);
    expect((await create()).audio_versions).toEqual([]);
    // The browser may not have read the length: zero is "not known", never a mismatch.
    expect((await create({ audio_versions: [{ language: 'hi', video_url: HINDI_VIDEO }] })).audio_versions).toEqual([hindi({ duration_sec: 0 })]);
  });

  it('reach the member feed, which finds the learning by either language', async () => {
    await tutorial({ title: 'Both', audio_versions: [hindi()] });
    await tutorial({ title: 'English only' });
    const inHindi = await Query.tutorials({}, { language: 'hi' }, member());
    expect(inHindi.rows.map((row) => [row.title, row.audio_versions])).toEqual([['Both', [hindi()]]]);
    expect((await Query.tutorials({}, { language: 'en' }, member())).total).toBe(2);
    expect((await Query.tutorials({}, { language: 'hi', search: 'english' }, member())).total).toBe(0);
  });

  it('are kept by an edit that does not send them, and removed by an empty list', async () => {
    const { id } = await tutorial({ audio_versions: [hindi()] });
    expect((await update(id, { title: 'Renamed' })).audio_versions).toEqual([hindi()]);
    expect((await update(id, { audio_versions: [] })).audio_versions).toEqual([]);
  });

  it('go with the video they were spoken over, unless the edit brings new ones', async () => {
    const { id } = await tutorial({ audio_versions: [hindi()] });
    expect((await update(id, { video_url: NEW_VIDEO })).audio_versions).toEqual([]);
    expect((await update(id, { video_url: VIDEO, audio_versions: [hindi()] })).audio_versions).toEqual([hindi()]);
  });

  it('are not listed under the learning’s own language, whatever is stored', async () => {
    const { id } = await tutorial({ audio_versions: [hindi()] });
    // An older portal turned the learning Hindi without knowing about the version.
    expect((await update(id, { language: 'hi' })).audio_versions).toEqual([]);
    const legacy = { _id: newId(), title: 't', topic: 'joining', language: 'en', video_url: VIDEO, status: 'DRAFT' } as unknown as ITutorial;
    expect(toTutorialPub(legacy).audio_versions).toEqual([]);
    const unread = { ...legacy, audio_versions: [{ language: 'hi', video_url: HINDI_VIDEO }] } as unknown as ITutorial;
    expect(toTutorialPub(unread).audio_versions).toEqual([hindi({ duration_sec: 0 })]);
  });
});

describe('what an other language is refused for', () => {
  it.each([
    ['the learning’s own language', [hindi({ language: 'en' })], 'must differ from the language of the video'],
    ['a different length', [hindi({ duration_sec: 63 })], 'within 2 seconds of its length'],
    ['the same language twice', [hindi(), hindi()], 'Add each language once'],
    ['a link that is not https', [hindi({ video_url: 'http://x.test/a.mp4' })], 'https'],
    ['a missing video', [hindi({ video_url: '' })], 'Upload the video first'],
    ['a format Support does not allow', [hindi({ video_url: 'https://ik.imagekit.io/duncit/a.avi' })], 'format not allowed'],
  ])('%s', async (_name, audio_versions, message) => {
    const error = await refusal(() => create({ audio_versions }));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    expect(JSON.stringify([error.message, error.extensions])).toContain(message);
    expect(await TutorialModel.countDocuments()).toBe(0);
  });

  it('a file over Support’s limits, pointing at the version and not the video', async () => {
    await changeSettings({ max_video_mb: 10, require_vertical: true });
    await MediaFileModel.create({ store: 'IMAGEKIT', url: HINDI_VIDEO, file_id: 'f1', size_bytes: 11 * 1024 * 1024, width: 1080, height: 1920 });
    const large = await refusal(() => create({ audio_versions: [hindi()] }));
    expect(large.extensions.field).toBe('audio_versions');
    expect(large.message).toContain('too large');
    await MediaFileModel.updateOne({ url: HINDI_VIDEO }, { $set: { size_bytes: 1024, width: 1920, height: 1080 } });
    expect((await refusal(() => create({ audio_versions: [hindi()] }))).message).toContain('vertical');
  });

  it('nothing, once saved: a tighter limit does not lock the words', async () => {
    const { id } = await tutorial({ audio_versions: [hindi()] });
    await MediaFileModel.create({ store: 'IMAGEKIT', url: HINDI_VIDEO, file_id: 'f1', size_bytes: 11 * 1024 * 1024, width: 1080, height: 1920 });
    await changeSettings({ max_video_mb: 10 });
    expect((await update(id, { title: 'New words', audio_versions: [hindi()] })).title).toBe('New words');
  });

  it('are not judged on a length nobody could read', async () => {
    const settings = await tutorialSettingsService.get();
    const versions = [{ language: 'hi' as const, video_url: HINDI_VIDEO }];
    const main = { title: 'Join a pod', topic: 'joining', language: 'en' as const, video_url: VIDEO, audio_versions: versions };
    await expect(assertTutorialRules(main, settings)).resolves.toBeUndefined();
  });
});
