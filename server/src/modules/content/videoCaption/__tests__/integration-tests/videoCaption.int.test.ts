/**
 * Subtitles of a Learning or an app promo video: asked for when the video
 * changes, made by Speech Intelligence and AI translation, corrected by hand
 * in the Website portal, and read by anyone once the video is public.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));
const chat = jest.fn();
jest.mock('@services/openai/openai.client', () => ({ openaiChat: (...args: unknown[]) => chat(...args) }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { speechIntegration, type SpeechJobView } from '@modules/ai/speech/integration/speech.integrations';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import { TutorialModel } from '@modules/support/tutorial/tutorial.model';
import { AppPageModel } from '../../../appPage/appPage.model';
import { VideoCaptionModel } from '../../videoCaption.model';
import { parseCaptionSourceId } from '../../videoCaption.owner';
import { videoCaptionResolvers } from '../../videoCaption.resolver';
import { requestVideoCaptions } from '../../videoCaption.service';
import { VIDEO_CAPTIONS_INTEGRATION } from '../../videoCaption.speech';

const { Query, Mutation } = videoCaptionResolvers;
const VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join.mp4';
const OTHER_VIDEO = 'https://ik.imagekit.io/duncit/production/support/tutorials/join-v2.mp4';
const newId = () => new Types.ObjectId().toHexString();
const support = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });
const website = () => makeContext({ id: newId(), roles: ['WEBSITE_MANAGER'] });
const member = () => makeContext({ id: newId(), roles: ['USER'] });

async function learning(over: Record<string, unknown> = {}) {
  const doc = await TutorialModel.create({ title: 'Join a pod', topic: 'joining', language: 'en', video_url: VIDEO, status: 'PUBLISHED', ...over });
  return String(doc._id);
}

const tracks = async (ownerId: string) =>
  (await VideoCaptionModel.find({ owner_id: ownerId }).sort({ language: 1 }).lean()).map(({ language, status, source, error, video_url, cues }) => ({
    language,
    status,
    source,
    error,
    video_url,
    texts: cues.map((cue) => cue.text),
  }));

const job = (ownerId: string, over: Partial<SpeechJobView> = {}): SpeechJobView => ({
  id: newId(),
  integration: VIDEO_CAPTIONS_INTEGRATION,
  source_id: `TUTORIAL:${ownerId}`,
  requested_by: newId(),
  media: { kind: 'MEDIA_URL', value: VIDEO },
  file_name: '',
  ...over,
});

async function transcriptOf(segments: { start_ms: number; end_ms: number; text: string }[]) {
  const doc = await TranscriptModel.create({ job_id: new Types.ObjectId(), integration: VIDEO_CAPTIONS_INTEGRATION, provider: 'SARVAM', segments });
  return { transcript_id: String(doc._id), text: '', language: 'en', duration_ms: 0, provider: 'SARVAM' as const, model: '' };
}

const answered = (lines: unknown) => ({ ok: true, content: JSON.stringify({ lines }), model: 'm' });
const integration = () => {
  const found = speechIntegration(VIDEO_CAPTIONS_INTEGRATION);
  if (!found?.onCompleted || !found.onFailed) throw new Error('video captions are not registered');
  return { onCompleted: found.onCompleted, onFailed: found.onFailed, found };
};

beforeAll(async () => {
  await VideoCaptionModel.createIndexes();
});

beforeEach(() => {
  enqueue.mockReset().mockResolvedValue({});
  chat.mockReset();
});

describe('the speech integration', () => {
  it('is registered for the Website portal, read by the staff who edit videos', () => {
    const { found } = integration();
    expect(found).toMatchObject({ portal: 'website', lane: 'BATCH', default_enabled: true, legacy_provider: null });
    expect(found.read_roles).toEqual(expect.arrayContaining(['SUPPORT_MANAGER', 'WEBSITE_MANAGER', 'ZONAL_ADMIN']));
  });

  it('reads only the source ids it writes', () => {
    expect(parseCaptionSourceId('TUTORIAL:abc')).toEqual({ kind: 'TUTORIAL', id: 'abc' });
    expect(parseCaptionSourceId('APP_PROMO:venue')).toEqual({ kind: 'APP_PROMO', id: 'venue' });
    expect(parseCaptionSourceId('CALL:abc')).toBeNull();
    expect(parseCaptionSourceId('TUTORIAL:')).toBeNull();
    expect(parseCaptionSourceId('no-colon')).toBeNull();
  });
});

describe('asking for captions', () => {
  it('marks both languages pending and asks Speech Intelligence for a forced transcript in the spoken language', async () => {
    const id = await learning({ language: 'hi' });
    const actor = newId();
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: VIDEO, spoken: 'hi', actorId: actor });
    expect(enqueue).toHaveBeenCalledWith({
      integration: 'video_captions',
      source_id: `TUTORIAL:${id}`,
      media: { kind: 'MEDIA_URL', value: VIDEO },
      requested_by: actor,
      options: { task: 'TRANSCRIBE', language: 'hi' },
      force: true,
    });
    expect(await tracks(id)).toEqual([
      { language: 'en', status: 'PENDING', source: 'AUTO', error: '', video_url: VIDEO, texts: [] },
      { language: 'hi', status: 'PENDING', source: 'AUTO', error: '', video_url: VIDEO, texts: [] },
    ]);
  });

  it('does nothing for a video that is not there', async () => {
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: newId(), video_url: '', spoken: 'en', actorId: newId() });
    expect(enqueue).not.toHaveBeenCalled();
    expect(await VideoCaptionModel.countDocuments()).toBe(0);
  });

  it('keeps the reason on the tracks when Speech Intelligence refuses, without failing the caller', async () => {
    const id = await learning();
    enqueue.mockRejectedValueOnce(new Error('Transcription is switched off for this feature in Tech › Speech Intelligence.'));
    await expect(requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: VIDEO, spoken: 'en', actorId: newId() })).resolves.toBeUndefined();
    expect((await tracks(id)).map((track) => [track.status, track.error])).toEqual([
      ['FAILED', 'Transcription is switched off for this feature in Tech › Speech Intelligence.'],
      ['FAILED', 'Transcription is switched off for this feature in Tech › Speech Intelligence.'],
    ]);
    enqueue.mockRejectedValueOnce('queue full');
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: VIDEO, spoken: 'en', actorId: newId() });
    expect((await tracks(id))[0].error).toBe('Captions could not be requested.');
  });

  it('refuses a video outside the Duncit media store before asking anyone', async () => {
    const id = await learning({ video_url: 'https://example.com/a.mp4' });
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: 'https://example.com/a.mp4', spoken: 'en', actorId: newId() });
    expect(enqueue).not.toHaveBeenCalled();
    expect((await tracks(id)).map((track) => track.error)).toEqual([
      'Only a video in the Duncit media store can be captioned.',
      'Only a video in the Duncit media store can be captioned.',
    ]);
  });

  it('leaves a hand-written track of the same video alone, and skips the request when both are', async () => {
    const id = await learning();
    const cues = [{ start_ms: 0, end_ms: 1000, text: 'Mine' }];
    await VideoCaptionModel.create({ owner_kind: 'TUTORIAL', owner_id: id, language: 'en', status: 'READY', source: 'EDITED', video_url: VIDEO, cues });
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: VIDEO, spoken: 'en', actorId: newId() });
    expect((await tracks(id)).map((track) => [track.language, track.status, track.source, track.texts])).toEqual([
      ['en', 'READY', 'EDITED', ['Mine']],
      ['hi', 'PENDING', 'AUTO', []],
    ]);
    expect(enqueue).toHaveBeenCalledTimes(1);

    await VideoCaptionModel.updateOne({ owner_id: id, language: 'hi' }, { $set: { source: 'EDITED', status: 'READY' } });
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: VIDEO, spoken: 'en', actorId: newId() });
    expect(enqueue).toHaveBeenCalledTimes(1);

    // A new video makes the corrections stale: both are made again.
    await requestVideoCaptions({ owner_kind: 'TUTORIAL', owner_id: id, video_url: OTHER_VIDEO, spoken: 'en', actorId: newId() });
    expect((await tracks(id)).map((track) => [track.status, track.source, track.video_url])).toEqual([
      ['PENDING', 'AUTO', OTHER_VIDEO],
      ['PENDING', 'AUTO', OTHER_VIDEO],
    ]);
  });
});

describe('a finished transcript', () => {
  it('becomes the spoken track and, translated line by line, the other one — timings kept', async () => {
    const id = await learning();
    chat.mockResolvedValueOnce(answered(['पॉड में शामिल हों।', 'टिकट बुक करें।']));
    const transcript = await transcriptOf([
      { start_ms: 1500.4, end_ms: 3000, text: '  Book   the ticket. ' },
      { start_ms: 0, end_ms: 1600, text: 'Join a pod.' },
      { start_ms: 3000, end_ms: 3000, text: 'zero length' },
      { start_ms: 3100, end_ms: 3500, text: '   ' },
    ]);
    const requester = newId();
    await integration().onCompleted(job(id, { requested_by: requester }), transcript);
    const [en, hi] = await VideoCaptionModel.find({ owner_id: id }).sort({ language: 1 }).lean();
    expect(en).toMatchObject({ status: 'READY', source: 'AUTO', video_url: VIDEO });
    expect(en.cues.map(({ start_ms, end_ms, text }) => ({ start_ms, end_ms, text }))).toEqual([
      { start_ms: 0, end_ms: 1600, text: 'Join a pod.' },
      { start_ms: 1600, end_ms: 3000, text: 'Book the ticket.' },
    ]);
    expect(hi.cues.map(({ start_ms, end_ms, text }) => ({ start_ms, end_ms, text }))).toEqual([
      { start_ms: 0, end_ms: 1600, text: 'पॉड में शामिल हों।' },
      { start_ms: 1600, end_ms: 3000, text: 'टिकट बुक करें।' },
    ]);
    const call = chat.mock.calls[0][0];
    expect(call).toMatchObject({ task: 'video_captions.translate', json: true, user_id: requester, detail: `TUTORIAL:${id}` });
    expect(call.messages[1].content).toContain('LANGUAGE: Hindi');
    expect(call.messages[1].content).toContain(JSON.stringify(['Join a pod.', 'Book the ticket.']));
  });

  it('translates a Hindi promo into English, and fails only that track when the AI answer does not match', async () => {
    await AppPageModel.create({ app_id: 'venue', promo_video_url: VIDEO, promo_language: 'hi', is_published: true });
    chat.mockResolvedValueOnce(answered(['Only one line']));
    const transcript = await transcriptOf([
      { start_ms: 0, end_ms: 1000, text: 'नमस्ते' },
      { start_ms: 1000, end_ms: 2000, text: 'वेन्यू' },
    ]);
    await integration().onCompleted(job('venue', { source_id: 'APP_PROMO:venue', requested_by: '' }), transcript);
    expect((await tracks('venue')).map((track) => [track.language, track.status, track.error])).toEqual([
      ['en', 'FAILED', 'The translation did not match the captions.'],
      ['hi', 'READY', ''],
    ]);
    expect(chat.mock.calls[0][0].user_id).toBeUndefined();
    expect(chat.mock.calls[0][0].messages[1].content).toContain('LANGUAGE: English');
  });

  it('keeps why the AI could not translate', async () => {
    const id = await learning();
    chat.mockResolvedValueOnce({ ok: false, code: 'DISABLED', status: 0, message: 'This AI feature is switched off in the AI portal (AI Features).', model: 'm' });
    await integration().onCompleted(job(id), await transcriptOf([{ start_ms: 0, end_ms: 1000, text: 'Hi' }]));
    expect((await tracks(id))[1]).toMatchObject({ language: 'hi', status: 'FAILED', error: 'This AI feature is switched off in the AI portal (AI Features).' });
  });

  it('spends nothing translating over a hand-written track of the same video', async () => {
    const id = await learning();
    await VideoCaptionModel.create({ owner_kind: 'TUTORIAL', owner_id: id, language: 'hi', status: 'READY', source: 'EDITED', video_url: VIDEO, cues: [] });
    await integration().onCompleted(job(id), await transcriptOf([{ start_ms: 0, end_ms: 1000, text: 'Hi' }]));
    expect(chat).not.toHaveBeenCalled();
    expect((await tracks(id)).map((track) => [track.language, track.status, track.source])).toEqual([
      ['en', 'READY', 'AUTO'],
      ['hi', 'READY', 'EDITED'],
    ]);
  });

  it('answers empty tracks for a silent video, and for a transcript that is gone', async () => {
    const id = await learning();
    await integration().onCompleted(job(id), { ...(await transcriptOf([])), transcript_id: newId() });
    expect(chat).not.toHaveBeenCalled();
    expect((await tracks(id)).map((track) => [track.status, track.texts])).toEqual([
      ['READY', []],
      ['READY', []],
    ]);
  });

  it('is dropped when the video changed since, the owner is gone, or the source is not a caption', async () => {
    const id = await learning({ video_url: OTHER_VIDEO });
    const transcript = await transcriptOf([{ start_ms: 0, end_ms: 1000, text: 'Hi' }]);
    await integration().onCompleted(job(id), transcript);
    await integration().onCompleted(job(newId()), transcript);
    await integration().onCompleted(job('x', { source_id: 'TUTORIAL:not-an-id' }), transcript);
    await integration().onCompleted(job('x', { source_id: 'APP_PROMO:nope' }), transcript);
    await integration().onCompleted(job('x', { source_id: 'APP_PROMO:host' }), transcript);
    await integration().onCompleted(job('x', { source_id: 'CALL:1' }), transcript);
    expect(await VideoCaptionModel.countDocuments()).toBe(0);
  });
});

describe('a failed transcription', () => {
  it('fails both tracks of the current video with the reason', async () => {
    const id = await learning();
    await integration().onFailed(job(id), 'The recording could not be read.');
    expect((await tracks(id)).map((track) => [track.status, track.error])).toEqual([
      ['FAILED', 'The recording could not be read.'],
      ['FAILED', 'The recording could not be read.'],
    ]);
    await integration().onFailed(job(id, { media: { kind: 'MEDIA_URL', value: OTHER_VIDEO } }), 'stale');
    expect((await tracks(id))[0].error).toBe('The recording could not be read.');
  });
});

describe('reading captions', () => {
  async function seed(ownerId: string, kind = 'TUTORIAL') {
    await VideoCaptionModel.create([
      { owner_kind: kind, owner_id: ownerId, language: 'hi', status: 'PENDING', video_url: VIDEO },
      { owner_kind: kind, owner_id: ownerId, language: 'en', status: 'READY', video_url: VIDEO, cues: [{ start_ms: 0, end_ms: 900, text: 'Hello' }] },
    ]);
  }

  it('gives anyone the finished tracks of a published Learning, and staff every track', async () => {
    const id = await learning();
    await seed(id);
    const anyone = await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, makeContext());
    expect(anyone).toEqual([
      { language: 'en', status: 'READY', source: 'AUTO', cues: [{ start_ms: 0, end_ms: 900, text: 'Hello' }], error: null, updated_at: expect.any(String) },
    ]);
    expect(await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, member())).toHaveLength(1);
    const staff = await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, website());
    expect(staff.map((track) => [track.language, track.status])).toEqual([
      ['en', 'READY'],
      ['hi', 'PENDING'],
    ]);
  });

  it('gives a visitor nothing of a draft, an unpublished app page or an unknown owner', async () => {
    const draft = await learning({ status: 'DRAFT' });
    await seed(draft);
    expect(await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: draft }, makeContext())).toEqual([]);
    expect(await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: draft }, support())).toHaveLength(2);
    await AppPageModel.create({ app_id: 'club', promo_video_url: VIDEO });
    await seed('club', 'APP_PROMO');
    expect(await Query.videoCaptions({}, { owner_kind: 'APP_PROMO', owner_id: 'club' }, makeContext())).toEqual([]);
    // Support writes Learnings, not app pages: a visitor's view of a promo.
    expect(await Query.videoCaptions({}, { owner_kind: 'APP_PROMO', owner_id: 'club' }, support())).toEqual([]);
    expect(await Query.videoCaptions({}, { owner_kind: 'APP_PROMO', owner_id: 'club' }, website())).toHaveLength(2);
    await AppPageModel.updateOne({ app_id: 'club' }, { $set: { is_published: true } });
    expect(await Query.videoCaptions({}, { owner_kind: 'APP_PROMO', owner_id: 'club' }, makeContext())).toHaveLength(1);
    expect(await Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: newId() }, makeContext())).toEqual([]);
  });

  it('gives the finished tracks of a staff-only Learning to its portal staff alone', async () => {
    const id = await learning({ audience: 'STAFF', portal: 'crm' });
    await seed(id);
    const read = (ctx: ReturnType<typeof makeContext>) => Query.videoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, ctx);
    expect(await read(makeContext())).toEqual([]);
    expect(await read(member())).toEqual([]);
    expect(await read(makeContext({ id: newId(), roles: ['HOST', 'VENUE_OWNER'] }))).toEqual([]);
    expect(await read(makeContext({ id: newId(), roles: ['FINANCE_MANAGER'] }))).toEqual([]);
    expect(await read(makeContext({ id: newId(), roles: ['CRM_MANAGER'] }))).toEqual([
      expect.objectContaining({ language: 'en', status: 'READY' }),
    ]);
    expect(await read(makeContext({ id: newId(), roles: ['LEARNING_MANAGER'] }))).toHaveLength(1);
    // A draft one is nobody's but the writers'.
    await TutorialModel.updateOne({ _id: id }, { $set: { status: 'DRAFT' } });
    expect(await read(makeContext({ id: newId(), roles: ['CRM_MANAGER'] }))).toEqual([]);
    expect(await read(support())).toHaveLength(2);
  });
});

describe('correcting captions by hand', () => {
  const cues = [
    { start_ms: 0, end_ms: 1000, text: '  Join a pod. ' },
    { start_ms: 1000, end_ms: 2500, text: 'Book it.' },
  ];

  it('saves READY, EDITED cues for the video the owner has now', async () => {
    const id = await learning();
    const saved = await Mutation.saveVideoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id, language: 'hi', cues }, website());
    expect(saved).toMatchObject({ language: 'hi', status: 'READY', source: 'EDITED', error: null });
    expect(saved.cues.map((cue) => cue.text)).toEqual(['Join a pod.', 'Book it.']);
    expect((await tracks(id))[0]).toMatchObject({ language: 'hi', video_url: VIDEO });
  });

  it('refuses cues out of order, overlapping, empty, too long or ending before they start', async () => {
    const id = await learning();
    const save = (bad: unknown) => Mutation.saveVideoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id, language: 'en', cues: bad }, support());
    const messages = async (bad: unknown) => {
      try {
        await save(bad);
      } catch (error) {
        return (error as { extensions: { errors: string[] } }).extensions.errors;
      }
      throw new Error('expected a refusal');
    };
    expect(await messages([{ start_ms: 0, end_ms: 2000, text: 'a' }, { start_ms: 1000, end_ms: 3000, text: 'b' }])).toEqual([
      'Captions must be in time order and must not overlap',
    ]);
    expect(await messages([{ start_ms: 500, end_ms: 500, text: 'a' }])).toEqual(['A caption must end after it starts']);
    expect(await messages([{ start_ms: 0, end_ms: 500, text: '  ' }])).toEqual(['Write the caption text']);
    expect(await messages([{ start_ms: -1, end_ms: 500, text: 'a' }])).toEqual(['A caption cannot start before the video']);
    expect((await messages([{ start_ms: 0, end_ms: 500, text: 'x'.repeat(201) }]))[0]).toContain('at most 200 characters');
    const many = Array.from({ length: 2001 }, (_, index) => ({ start_ms: index * 10, end_ms: index * 10 + 10, text: 'a' }));
    expect(await messages(many)).toEqual(['At most 2000 captions']);
    expect(await messages(null)).toEqual(['Add the captions']);
    await expect(save([])).resolves.toMatchObject({ cues: [] });
  });

  it('refuses a member, a visitor, an unknown owner and one with no video', async () => {
    const id = await learning();
    const args = { owner_kind: 'TUTORIAL' as const, owner_id: id, language: 'en' as const, cues };
    await expect(Mutation.saveVideoCaptions({}, args, member())).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Mutation.saveVideoCaptions({}, args, makeContext())).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await expect(Mutation.saveVideoCaptions({}, { ...args, owner_id: newId() }, support())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await AppPageModel.create({ app_id: 'gig' });
    await expect(Mutation.saveVideoCaptions({}, { ...args, owner_kind: 'APP_PROMO', owner_id: 'gig' }, website())).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(Mutation.saveVideoCaptions({}, { ...args, owner_kind: 'APP_PROMO', owner_id: 'gig' }, support())).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
  });
});

describe('regenerating', () => {
  it('makes both tracks again, replacing hand-written ones, and answers them', async () => {
    const id = await learning({ language: 'hi' });
    await VideoCaptionModel.create({ owner_kind: 'TUTORIAL', owner_id: id, language: 'en', status: 'READY', source: 'EDITED', video_url: VIDEO });
    const staff = support();
    const answer = await Mutation.regenerateVideoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, staff);
    expect(answer.map((track) => [track.language, track.status, track.source])).toEqual([
      ['en', 'PENDING', 'AUTO'],
      ['hi', 'PENDING', 'AUTO'],
    ]);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ requested_by: staff.user?.id, options: { task: 'TRANSCRIBE', language: 'hi' } }));
  });

  it('refuses a member and an owner without a video', async () => {
    const id = await learning();
    await expect(Mutation.regenerateVideoCaptions({}, { owner_kind: 'TUTORIAL', owner_id: id }, member())).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
    await expect(Mutation.regenerateVideoCaptions({}, { owner_kind: 'APP_PROMO', owner_id: 'brand' }, website())).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });
  });
});
