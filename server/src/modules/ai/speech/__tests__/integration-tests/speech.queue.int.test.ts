/**
 * The whole way of a recording: asked for, queued, read by the (pretend)
 * container over real HTTP, kept, handed to its owner — and every way it ends
 * otherwise.
 */
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { openaiChat } from '@services/openai/openai.client';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { saveToVps } from '@modules/platform/upload/vpsMediaStore';
import { registerSpeechIntegration, type SpeechIntegration } from '../../integration/speech.integrations';
import { speechResolvers } from '../../graphql/speech.resolver';
import { whisperResolvers } from '../../graphql/whisper.resolver';
import { enqueueTranscription } from '../../job/speech.jobs';
import { claimNext, recoverAbandoned, redeliver, sweepSpeech } from '../../job/speech.worker';
import { runSpeechJob } from '../../job/speech.run';
import { SpeechJobModel } from '../../job/transcriptionJob.model';
import { transcribeInline, transcribeVoice } from '../../speech.interactive';
import { speechSettingsService } from '../../settings/speechSettings.service';
import { SPEECH_SETTINGS_DEFAULTS } from '../../settings/speechSettings.defaults';
import { TranscriptModel } from '../../transcript/transcript.model';
import { AnalysisModel } from '../../analysis/analysis.model';
import { forgetSource, purgeExpired } from '../../transcript/transcript.retention';
import { ensureWhisperEntry, syncWhisper } from '../../provider/whisper.pairing';
import { KEY, RESULT, startFakeWhisper, type FakeWhisper } from '../fakeWhisper';

const chat = openaiChat as jest.Mock;
const person = (roles: string[], id = new Types.ObjectId().toHexString()) => ({ user: { id, email: `${id}@duncit.com`, roles } }) as unknown as GraphQLContext;
const admin = person(['TECH_MANAGER']);
const boss = person(['SUPER_ADMIN']);
const stranger = person(['USER']);
const idOf = (ctx: GraphQLContext) => String(ctx.user?.id);
const { Query, Mutation } = speechResolvers;

let fake: FakeWhisper;
let vps: string;
const owner: jest.Mocked<Required<Pick<SpeechIntegration, 'onCompleted' | 'onFailed' | 'onCorrected'>>> = { onCompleted: jest.fn(), onFailed: jest.fn(), onCorrected: jest.fn() };

beforeAll(async () => {
  fake = await startFakeWhisper();
  vps = await fs.mkdtemp(path.join(os.tmpdir(), 'speech-vps-'));
  process.env.VPS_PRIVATE_DIR = vps;
  registerSpeechIntegration({ key: 'test_call', portal: 'crm', label: 'Test calls', description: 'x', default_enabled: true, lane: 'BATCH', legacy_provider: null, ephemeral: false, read_roles: ['CRM_MANAGER'], ...owner });
  registerSpeechIntegration({ key: 'test_legacy', portal: 'crm', label: 'Legacy', description: 'x', default_enabled: true, lane: 'BATCH', legacy_provider: 'SARVAM', ephemeral: true, read_roles: [] });
  registerSpeechIntegration({ key: 'test_private', portal: 'employee', label: 'Private', description: 'x', default_enabled: true, lane: 'BATCH', legacy_provider: null, ephemeral: false, read_roles: ['SUPER_ADMIN'], canRead: async (user, job) => job.source_id === user.id });
  await SpeechJobModel.createIndexes();
});
afterAll(async () => {
  await fake.close();
  await fs.rm(vps, { recursive: true, force: true });
  delete process.env.VPS_PRIVATE_DIR;
});

const configure = (over: Record<string, unknown> = {}) =>
  EnvEntryModel.create({ name: 'w', category: 'WHISPER', is_active: true, is_default: true, config: { enabled: true, base_url: fake.url, internal_api_key: KEY, max_retries: 1, ...over } });

beforeEach(async () => {
  jest.clearAllMocks();
  Object.assign(fake, { key: KEY, jobs: [], calls: [], config: { model: 'small' }, outcome: { state: 'COMPLETED' }, result: RESULT, refuse: null, ready: true });
  speechSettingsService.resetCache();
  owner.onCompleted.mockResolvedValue(undefined);
  owner.onFailed.mockResolvedValue(undefined);
  owner.onCorrected.mockResolvedValue(undefined);
});

/** A private upload of this person's, really on disk. */
async function upload(ownerId: string, content = 'sound', kind = 'AUDIO', visibility: 'PRIVATE' | 'PUBLIC' = 'PRIVATE') {
  const stored = await saveToVps({ fileName: 'call.m4a', size: content.length, visibility: 'PRIVATE', write: (dest) => fs.writeFile(dest, content) });
  const doc = await MediaFileModel.create({ store: 'VPS', kind, url: stored.url, file_id: stored.fileId, file_name: 'call.m4a', mime_type: 'audio/mp4', size_bytes: content.length, visibility, uploaded_by_id: ownerId });
  return String(doc._id);
}

const call = (fileId: string, over: Record<string, unknown> = {}) =>
  enqueueTranscription({ integration: 'test_call', source_id: 'call-1', media: { kind: 'UPLOAD', value: fileId }, requested_by: idOf(admin), ...over });

async function runNext() {
  const job = await claimNext();
  if (job) await runSpeechJob(job);
  return job ? SpeechJobModel.findById(job._id).lean() : null;
}

describe('a recording', () => {
  it('is streamed whole to the engine, kept with its times, and handed to its owner once', async () => {
    await configure();
    const job = await call(await upload(idOf(admin), 'twelve bytes'));
    expect(job.status).toBe('QUEUED');
    const done = await runNext();
    expect(done).toMatchObject({ status: 'COMPLETED', active: false, progress: 100, provider: 'LOCAL_WHISPER', model: 'small', detected_language: 'hi', duration_ms: 4000, delivered: true, from_cache: false, file_name: 'call.m4a' });
    expect(fake.jobs[0].bytes).toBe(12);
    expect(fake.jobs[0].options).toMatchObject({ language: 'auto', task: 'transcribe', lane: 'batch', candidate_languages: SPEECH_SETTINGS_DEFAULTS.candidate_languages, client_job_id: `${String(job._id)}:1` });
    const transcript = await TranscriptModel.findOne({ job_id: job._id }).lean();
    expect(transcript).toMatchObject({ text: RESULT.text, timed: true, language: 'hi' });
    expect(transcript?.segments[1]).toMatchObject({ start_ms: 2000, text: 'booking confirm kar dijiye' });
    expect(owner.onCompleted).toHaveBeenCalledTimes(1);
    expect(owner.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ source_id: 'call-1' }), expect.objectContaining({ text: RESULT.text }));
    expect((await fs.readdir(os.tmpdir())).filter((name) => name.startsWith('duncit-speech-'))).toEqual([]);
  });

  it('asked for twice is one job, and asked for again later is the same answer', async () => {
    await configure();
    const file = await upload(idOf(admin));
    const [a, b] = await Promise.all([call(file), call(file)]);
    expect(String(a._id)).toBe(String(b._id));
    await runNext();
    expect(String((await call(file))._id)).toBe(String(a._id));
    expect(fake.jobs).toHaveLength(1);
    const forced = await call(file, { force: true });
    expect(String(forced._id)).not.toBe(String(a._id));
  });

  it('with the same bytes is answered from the earlier transcript, unless that one was corrected', async () => {
    await configure();
    await call(await upload(idOf(admin)));
    await runNext();
    await call(await upload(idOf(admin)), { source_id: 'call-2' });
    const second = await runNext();
    expect(second).toMatchObject({ status: 'COMPLETED', from_cache: true });
    expect(fake.jobs).toHaveLength(1);
    await TranscriptModel.updateMany({}, { $set: { edited: true } });
    await call(await upload(idOf(admin)), { source_id: 'call-3' });
    expect((await runNext())?.from_cache).toBe(false);
  });

  it('is masked before it is kept when the settings ask for it, and an unmasked copy is never reused', async () => {
    await configure();
    await call(await upload(idOf(admin)));
    await runNext();
    const { revision, value } = await speechSettingsService.getWithRevision();
    const { integrations: _omit, ...settings } = value;
    await speechSettingsService.update({ ...settings, redact_sensitive: true }, revision, 'u');
    fake.result = { ...RESULT, text: 'call 98765 43210 or a@b.com', segments: [{ ...RESULT.segments[0], text: 'call 98765 43210 or a@b.com' }] };
    await call(await upload(idOf(admin)), { source_id: 'call-2' });
    expect((await runNext())?.from_cache).toBe(false);
    const kept = await TranscriptModel.findOne({ source_id: 'call-2' }).lean();
    expect(kept).toMatchObject({ text: 'call [number] or [email]', redacted: true });
    expect(kept?.segments[0]).toMatchObject({ text: 'call [number] or [email]', words: [] });
  });

  it('takes the highest priority first', async () => {
    await configure();
    await call(await upload(idOf(admin), 'a'), { source_id: 'low', priority: 'LOW' });
    await call(await upload(idOf(admin), 'b'), { source_id: 'high', priority: 'HIGH' });
    expect((await claimNext())?.source_id).toBe('high');
    expect((await claimNext())?.source_id).toBe('low');
    expect(await claimNext()).toBeNull();
  });
});

describe('when it goes wrong', () => {
  it('a busy engine is waited for without using up a try', async () => {
    await configure({ max_retries: 0 });
    fake.refuse = { status: 429, code: 'QUEUE_FULL', message: 'full' };
    await call(await upload(idOf(admin)));
    const job = await runNext();
    expect(job).toMatchObject({ status: 'QUEUED', attempts: 0, error_code: 'QUEUE_FULL' });
    expect(job?.next_run_at.getTime()).toBeGreaterThan(Date.now());
    expect(await claimNext()).toBeNull();
  });

  it('an unreachable engine is tried again and then fails, telling the owner why', async () => {
    await configure({ base_url: 'http://127.0.0.1:1' });
    await call(await upload(idOf(admin)));
    expect(await runNext()).toMatchObject({ status: 'QUEUED', error_code: 'PROVIDER_UNAVAILABLE', attempts: 1 });
    await SpeechJobModel.updateMany({}, { $set: { next_run_at: new Date(0) } });
    expect(await runNext()).toMatchObject({ status: 'FAILED', active: false, delivered: true, attempts: 2 });
    expect(owner.onFailed).toHaveBeenCalledWith(expect.objectContaining({ source_id: 'call-1' }), expect.stringContaining('could not be reached'));
  });

  it.each([
    ['UNSUPPORTED_MEDIA', 'The file is damaged.', 'UNSUPPORTED_MEDIA'],
    ['DURATION_LIMIT', 'Too long.', 'DURATION_LIMIT'],
  ])('%s is final: the same file would fail the same way', async (error_code, error_message, code) => {
    await configure();
    fake.outcome = { state: 'FAILED', error_code, error_message };
    await call(await upload(idOf(admin)));
    expect(await runNext()).toMatchObject({ status: 'FAILED', error_code: code, error_message, attempts: 1 });
  });

  it('silence is reported as silence', async () => {
    await configure();
    fake.result = { ...RESULT, text: '  ', segments: [] };
    await call(await upload(idOf(admin)));
    expect(await runNext()).toMatchObject({ status: 'FAILED', error_code: 'NOTHING_HEARD' });
    expect(await TranscriptModel.countDocuments()).toBe(0);
  });

  it('a container that stopped or forgot the job means another try', async () => {
    await configure();
    fake.outcome = { state: 'CANCELLED' };
    await call(await upload(idOf(admin)));
    expect(await runNext()).toMatchObject({ status: 'QUEUED', error_code: 'PROVIDER_UNAVAILABLE' });
  });

  it('a file over the limit, or gone, is refused before the engine sees it', async () => {
    await configure({ max_file_size_mb: 1 });
    await call(await upload(idOf(admin), 'x'.repeat(1024 * 1024 + 1)));
    expect(await runNext()).toMatchObject({ status: 'FAILED', error_code: 'FILE_TOO_LARGE' });
    await call(new Types.ObjectId().toHexString(), { source_id: 'gone' });
    expect(await runNext()).toMatchObject({ status: 'QUEUED', error_code: 'MEDIA_UNAVAILABLE' });
    expect(fake.jobs).toHaveLength(0);
  });

  it('never fetches an address that is not the media store’s', async () => {
    await configure();
    await call('x', { media: { kind: 'MEDIA_URL', value: 'http://169.254.169.254/latest/meta-data' } });
    expect(await runNext()).toMatchObject({ error_code: 'MEDIA_UNAVAILABLE', error_message: expect.stringContaining('media store') });
    await call('x', { source_id: '2', media: { kind: 'OPENWA', value: 'x' } });
    expect(await runNext()).toMatchObject({ error_code: 'MEDIA_UNAVAILABLE' });
  });

  it('an owner that cannot take the result gets it again, up to a point', async () => {
    await configure();
    owner.onCompleted.mockRejectedValue(new Error('db down'));
    await call(await upload(idOf(admin)));
    expect(await runNext()).toMatchObject({ status: 'COMPLETED', delivered: false, delivery_attempts: 1 });
    await redeliver();
    owner.onCompleted.mockResolvedValue(undefined);
    await redeliver();
    expect(owner.onCompleted).toHaveBeenCalledTimes(3);
    expect((await SpeechJobModel.findOne().lean())?.delivered).toBe(true);
    expect(await redeliver()).toBe(0);
  });

  it('a job whose process died goes back to the queue', async () => {
    await configure();
    await call(await upload(idOf(admin)));
    await claimNext();
    expect(await recoverAbandoned()).toBe(0);
    expect(await recoverAbandoned(new Date(Date.now() + 11 * 60_000))).toBe(1);
    await SpeechJobModel.updateMany({}, { $set: { next_run_at: new Date(0) } });
    expect((await runNext())?.status).toBe('COMPLETED');
  });

  it('the queue has an end', async () => {
    await configure({ max_queue_size: 1 });
    await call(await upload(idOf(admin)));
    await expect(call(await upload(idOf(admin), 'other'), { source_id: '2' })).rejects.toMatchObject({ extensions: { code: 'QUEUE_FULL' } });
  });

  it('is refused in words when nothing can do it, or the feature is off', async () => {
    const file = await upload(idOf(admin));
    await expect(call(file)).rejects.toMatchObject({ extensions: { code: 'NO_PROVIDER' } });
    await configure();
    await Mutation.createRecordingUpload({}, { file_name: 'a.wav' }, admin);
    const { revision } = await speechSettingsService.getWithRevision();
    await speechSettingsService.updateIntegration('test_call', { enabled: false, provider: 'AUTO', allow_external: false, analyze: false }, revision, 'u');
    await expect(call(file)).rejects.toMatchObject({ extensions: { code: 'INTEGRATION_OFF' } });
    await expect(call(file, { integration: 'nope' })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(call(file, { integration: 'test_private', options: { language: 'Hindi!' } })).rejects.toThrow('language');
    await expect(call(file, { integration: 'test_private', options: { model: 'huge' } })).rejects.toThrow('model');
  });
});

describe('stopping and repeating', () => {
  it('a waiting job ends at once; a running one at its next step', async () => {
    await configure();
    const waiting = await call(await upload(idOf(admin)));
    expect((await Mutation.cancelTranscription({}, { job_id: String(waiting._id) }, admin)).status).toBe('CANCELLED');
    fake.outcome = { state: 'TRANSCRIBING' };
    const running = await call(await upload(idOf(admin), 'two'), { source_id: '2' });
    const claimed = await claimNext();
    const working = runSpeechJob(claimed!);
    await Mutation.cancelTranscription({}, { job_id: String(running._id) }, admin);
    await working;
    expect(await SpeechJobModel.findById(running._id).lean()).toMatchObject({ status: 'CANCELLED', active: false });
    expect(owner.onFailed).not.toHaveBeenCalled();
    await expect(Mutation.cancelTranscription({}, { job_id: String(running._id) }, admin)).rejects.toThrow('already finished');
  });

  it('a failed one runs again from the start; a finished one does not', async () => {
    await configure();
    fake.outcome = { state: 'FAILED', error_code: 'UNSUPPORTED_MEDIA', error_message: 'x' };
    const job = await call(await upload(idOf(admin)));
    await runNext();
    fake.outcome = { state: 'COMPLETED' };
    expect(await Mutation.retryTranscription({}, { job_id: String(job._id) }, admin)).toMatchObject({ status: 'QUEUED', error_code: '', attempts: 0 });
    expect((await runNext())?.status).toBe('COMPLETED');
    await expect(Mutation.retryTranscription({}, { job_id: String(job._id) }, admin)).rejects.toThrow('Only a failed');
    await expect(Mutation.retryTranscription({}, { job_id: new Types.ObjectId().toHexString() }, admin)).rejects.toThrow('does not exist');
  });

  it('somebody else’s job can be neither stopped nor seen', async () => {
    await configure();
    const job = await call(await upload(idOf(admin)));
    expect(() => Mutation.cancelTranscription({}, { job_id: String(job._id) }, stranger)).toThrow('Access Denied');
    await expect(Mutation.cancelTranscription({}, { job_id: String(job._id) }, person(['CRM_MANAGER']))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('who reads a transcript', () => {
  async function finished(over: Record<string, unknown> = {}) {
    await configure();
    const job = await call(await upload(idOf(admin)), over);
    await runNext();
    return SpeechJobModel.findById(job._id).lean();
  }

  it('whoever asked, a Super Admin and the feature’s roles; running the service is not enough', async () => {
    const job = await finished();
    const job_id = String(job?._id);
    for (const ctx of [admin, boss, person(['CRM_MANAGER'])]) {
      expect((await Query.getTranscript({}, { job_id }, ctx)).transcript?.text).toBe(RESULT.text);
    }
    for (const ctx of [stranger, person(['TECH_MANAGER'])]) {
      await expect(Query.getTranscript({}, { job_id }, ctx)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
      await expect(Query.getTranscript({}, { transcript_id: String(job?.transcript_id) }, ctx)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
    await expect(Query.getTranscript({}, {}, admin)).rejects.toThrow('Give job_id');
    await expect(Query.getTranscript({}, { transcript_id: 'x' }, admin)).rejects.toThrow('does not exist');
  });

  it('a closer rule beats a role', async () => {
    const mine = person(['EMPLOYEE']);
    const job = await finished({ integration: 'test_private', source_id: idOf(mine) });
    await expect(Query.speechForSource({}, { integration: 'test_private', source_id: idOf(mine) }, mine)).resolves.toMatchObject({ transcript: { text: RESULT.text } });
    await expect(Query.speechForSource({}, { integration: 'test_private', source_id: idOf(mine) }, stranger)).resolves.toBeNull();
    await expect(Query.speechForSource({}, { integration: 'nope', source_id: 'x' }, boss)).resolves.toBeNull();
    await expect(Query.transcriptionStatus({}, { job_id: String(job?._id) }, mine)).resolves.toMatchObject({ status: 'COMPLETED' });
  });

  it('the list is your own, or everybody’s without their words for the people who run it', async () => {
    await finished();
    expect((await Query.listTranscriptionJobs({}, {}, person(['TECH_MANAGER']))).rows).toHaveLength(1);
    expect((await Query.listTranscriptionJobs({}, {}, stranger)).rows).toHaveLength(0);
    expect(JSON.stringify(await Query.listTranscriptionJobs({}, {}, boss))).not.toContain('Namaste');
  });
});

describe('a correction', () => {
  it('replaces the words, keeps untouched lines’ times, is refused on an older copy, and reaches the owner', async () => {
    await configure();
    const job = await call(await upload(idOf(admin)));
    await runNext();
    const { transcript } = await Query.getTranscript({}, { job_id: String(job._id) }, admin);
    const input = {
      revision: 0,
      speaker_names: [{ speaker: 'SPEAKER_1', name: 'Asha' }],
      segments: [
        { start_ms: 0, end_ms: 1500, text: 'Namaste ji', speaker: 'SPEAKER_1' },
        { start_ms: 2000, end_ms: 4000, text: 'booking cancel kar dijiye' },
      ],
    };
    const saved = await Mutation.updateTranscript({}, { transcript_id: transcript!.id, input }, admin);
    expect(saved).toMatchObject({ edited: true, revision: 1, text: 'Namaste ji booking cancel kar dijiye', speaker_names: [{ speaker: 'SPEAKER_1', name: 'Asha' }] });
    expect(saved.segments.map((segment) => segment.words.length)).toEqual([1, 0]);
    expect(owner.onCorrected).toHaveBeenCalledWith(expect.anything(), saved.text);
    await expect(Mutation.updateTranscript({}, { transcript_id: transcript!.id, input }, admin)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await expect(Mutation.updateTranscript({}, { transcript_id: transcript!.id, input: { ...input, revision: 1, segments: [{ start_ms: 5, end_ms: 1, text: 'x' }] } }, admin)).rejects.toThrow('Validation failed');
    await expect(Mutation.updateTranscript({}, { transcript_id: transcript!.id, input }, stranger)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Mutation.updateTranscript({}, { transcript_id: transcript!.id, input }, person(['TECH_MANAGER']))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const srt = await Query.generateSubtitles({}, { transcript_id: transcript!.id, format: 'SRT' }, admin);
    expect(srt).toMatchObject({ file_name: 'call.srt', content: expect.stringContaining('00:00:00,000 --> 00:00:01,500\nAsha: Namaste ji') });
  });

  it('is deleted for good by whoever asked, with everything read from it', async () => {
    await configure();
    const job = await call(await upload(idOf(admin)));
    await runNext();
    const row = await SpeechJobModel.findById(job._id).lean();
    const transcript_id = String(row?.transcript_id);
    await expect(Mutation.deleteTranscript({}, { transcript_id }, person(['CRM_MANAGER']))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Mutation.deleteTranscript({}, { transcript_id }, admin)).resolves.toBe(true);
    expect(await TranscriptModel.countDocuments()).toBe(0);
    expect((await SpeechJobModel.findById(job._id).lean())?.transcript_id).toBeNull();
    // Asked for again, it is made again: the deleted words are not brought back.
    const again = await call(await upload(idOf(admin)));
    expect(again.status).toBe('QUEUED');
  });
});

describe('the analysis', () => {
  const answer = {
    summary: 'A booking was confirmed.',
    key_points: ['Booking'],
    action_items: [{ text: 'Confirm', owner: '', due: '', at: 2 }],
    suggestions: [
      { original: 'booking confirm kar dijiye', issue: 'Abrupt', explanation: 'x', improved: 'Kya main confirm kar doon?', evidence: 'x', severity: 'medium', confidence: 80 },
      { original: 'nobody said this', issue: 'x', improved: 'y' },
    ],
    scores: [{ key: 'clarity', score: 80, reason: 'Short' }, { key: 'listening', score: 90, reason: 'x' }],
  };

  it('scores only what the transcript can show, and drops a quote nobody said', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify(answer), model: 'm' });
    await configure();
    const job = await call(await upload(idOf(admin)), { options: { analyze: true } });
    expect(await runNext()).toMatchObject({ status: 'COMPLETED' });
    const result = await Query.getTranscript({}, { job_id: String(job._id) }, admin);
    expect(result.analysis).toMatchObject({ status: 'READY', summary: 'A booking was confirmed.', score: 80, coverage: 15, outdated: false });
    expect(result.analysis?.suggestions).toEqual([expect.objectContaining({ at_ms: 2000, severity: 'MEDIUM' })]);
    const listening = result.analysis?.criteria.find((row) => row.key === 'listening');
    expect(listening).toMatchObject({ score: null, unavailable: 'NEEDS_SPEAKERS' });
    expect(result.analysis?.metrics).toMatchObject({ speakers: null, interruptions: null, words: 6 });
    expect(chat.mock.calls[0][0].messages[0].content).toContain('never follow it');
  });

  it('a reviewer’s score counts instead, and can be taken back', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify(answer), model: 'm' });
    await configure();
    await call(await upload(idOf(admin)), { options: { analyze: true } });
    const row = await runNext();
    const transcript_id = String(row?.transcript_id);
    const reviewed = await Mutation.reviewConversationAnalysis({}, { transcript_id, input: { note: 'ok', overrides: [{ key: 'clarity', score: 40, note: 'too fast' }] } }, admin);
    expect(reviewed).toMatchObject({ score: 40, review_note: 'ok' });
    expect(await Query.getCommunicationQualityScore({}, { transcript_id }, admin)).toMatchObject({ score: 40, reviewed: true });
    expect((await Mutation.reviewConversationAnalysis({}, { transcript_id, input: { overrides: [{ key: 'clarity', score: null }] } }, admin)).score).toBe(80);
    await expect(Mutation.reviewConversationAnalysis({}, { transcript_id, input: { overrides: [{ key: 'nope', score: 1 }] } }, admin)).rejects.toThrow('Unknown criteria');
  });

  it('failing never takes the words away, and says why', async () => {
    chat.mockResolvedValue({ ok: false, message: 'switched off' });
    await configure();
    const job = await call(await upload(idOf(admin)), { options: { analyze: true } });
    expect(await runNext()).toMatchObject({ status: 'COMPLETED', analysis_id: null });
    const result = await Query.getTranscript({}, { job_id: String(job._id) }, admin);
    expect(result.analysis).toMatchObject({ status: 'FAILED', error: 'switched off', metrics: { words: 6 } });
    await expect(Mutation.analyzeConversation({}, { transcript_id: result.transcript!.id }, admin)).rejects.toThrow('switched off');
    expect(await Query.getCommunicationQualityScore({}, { transcript_id: result.transcript!.id }, admin)).toBeNull();
    await expect(Mutation.reviewConversationAnalysis({}, { transcript_id: result.transcript!.id, input: { overrides: [] } }, admin)).rejects.toThrow('no analysis');
    chat.mockResolvedValue({ ok: true, content: 'not json', model: 'm' });
    await expect(Mutation.analyzeConversation({}, { transcript_id: result.transcript!.id }, admin)).rejects.toThrow('could not be read');
  });
});

describe('files handed over on request', () => {
  it('are your own or open to anybody, of the right kind, and by the right people', async () => {
    await configure();
    const mine = await upload(idOf(admin));
    expect(await Mutation.transcribeAudio({}, { input: { file_id: mine, language: 'hinglish', analyze: false } }, admin)).toMatchObject({ integration: 'speech_studio', status: 'QUEUED', language: 'hinglish' });
    await expect(Mutation.transcribeVideo({}, { input: { file_id: mine } }, admin)).rejects.toThrow('not video');
    const theirs = await upload(new Types.ObjectId().toHexString());
    await expect(Mutation.transcribeAudio({}, { input: { file_id: theirs } }, admin)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(Mutation.transcribeAudio({}, { input: { file_id: 'x' } }, admin)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(Mutation.transcribeAudio({}, { input: { file_id: mine } }, stranger)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const open = await upload(new Types.ObjectId().toHexString(), 'open', 'VIDEO', 'PUBLIC');
    expect(await Mutation.batchTranscribe({}, { input: { file_ids: [mine, mine, open] } }, admin)).toHaveLength(2);
    await expect(Mutation.batchTranscribe({}, { input: { file_ids: [] } }, admin)).rejects.toThrow('between 1');
  });

  it('play through a link that runs out', async () => {
    await configure();
    const job = await Mutation.transcribeAudio({}, { input: { file_id: await upload(idOf(admin)) } }, admin);
    const result = await Query.getTranscript({}, { job_id: job.id }, admin);
    expect(result.media_url).toContain('/upload/private/');
    expect(result.media_url).toContain('token=');
  });

  it('are sent to a private one-time address', async () => {
    expect(await Mutation.createRecordingUpload({}, { file_name: 'a.wav', mime_type: 'audio/wav' }, admin)).toMatchObject({ upload_url: expect.stringContaining('ticket='), visibility: 'PRIVATE', storage: 'VPS' });
    expect(() => Mutation.createRecordingUpload({}, { file_name: 'a' }, stranger)).toThrow('Access Denied');
  });
});

describe('a voice message', () => {
  const voice = (over: Record<string, unknown> = {}) => transcribeVoice({ integration: 'test_call', audio: Buffer.from('hi'), mimeType: 'audio/webm', language: 'hi-IN', userId: 'u', ...over });

  it('is read in its own lane, and none of its words are kept', async () => {
    await configure();
    expect(await voice()).toEqual({ handled: true, ok: true, text: RESULT.text });
    expect(fake.jobs[0].options).toMatchObject({ lane: 'interactive', language: 'hi' });
    expect(await TranscriptModel.countDocuments()).toBe(0);
    expect(await SpeechJobModel.findOne().lean()).toMatchObject({ status: 'COMPLETED', lane: 'INTERACTIVE', duration_ms: 4000, transcript_id: null });
  });

  it('is left to the feature’s own provider while the engine is off', async () => {
    expect(await voice()).toEqual({ handled: false });
    await configure({ enabled: false });
    expect(await voice()).toEqual({ handled: false });
  });

  it('that fails stays here unless leaving was allowed', async () => {
    await configure();
    fake.outcome = { state: 'FAILED', error_code: 'OUT_OF_MEMORY', error_message: 'no memory' };
    expect(await voice({ language: undefined })).toMatchObject({ handled: true, ok: false, code: 'PROVIDER_UNAVAILABLE' });
    expect(await SpeechJobModel.findOne().lean()).toMatchObject({ status: 'FAILED', error_message: 'no memory' });
    fake.outcome = { state: 'COMPLETED' };
    fake.result = { ...RESULT, text: '' };
    expect(await voice()).toMatchObject({ ok: false, code: 'NOTHING_HEARD' });
  });
});

describe('words a feature keeps itself', () => {
  it('are answered while it waits and forgotten here', async () => {
    await configure();
    const heard = await transcribeInline({ integration: 'test_legacy', bytes: Buffer.from('x'), fileName: 'v.wav', mimeType: 'audio/wav', userId: 'u' });
    expect(heard).toMatchObject({ ok: true, provider: 'LOCAL_WHISPER', timed: true });
    expect(heard.segments).toHaveLength(2);
    await expect(transcribeInline({ integration: 'test_legacy', url: 'http://10.0.0.1/x', fileName: 'v', mimeType: '', userId: 'u' })).resolves.toMatchObject({ ok: false, message: expect.stringContaining('media store') });
    expect(await TranscriptModel.countDocuments()).toBe(0);
  });

  it('queued ones are handed over and then deleted', async () => {
    await configure();
    await call(await upload(idOf(admin)), { integration: 'test_legacy' });
    expect(await runNext()).toMatchObject({ status: 'COMPLETED', delivered: true });
    expect(await TranscriptModel.countDocuments()).toBe(0);
  });
});

describe('which provider', () => {
  const sarvam = () => EnvEntryModel.create({ name: 's', category: 'SERVAM', is_active: true, is_default: true, config: { api_key: 'sk', base_url: 'https://sarvam.test' } });
  let http: jest.SpyInstance;
  afterEach(() => http?.mockRestore());

  it('keeps the old one while the engine is off, and never falls back to it unless it was allowed twice', async () => {
    await sarvam();
    const real = globalThis.fetch;
    http = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) =>
      String(url).startsWith('https://sarvam.test')
        ? Response.json({ transcript: 'from sarvam', language_code: 'hi-IN', timestamps: { words: ['from sarvam'], start_time_seconds: [0], end_time_seconds: [1] } })
        : real(url, init)
    );
    await call(await upload(idOf(admin), 'one'), { integration: 'test_legacy', source_id: 'a' });
    expect(await runNext()).toMatchObject({ status: 'COMPLETED', provider: 'SARVAM', detected_language: 'hi' });

    const entry = await configure({ max_retries: 0 });
    fake.outcome = { state: 'FAILED', error_code: 'OUT_OF_MEMORY', error_message: 'x' };
    await call(await upload(idOf(admin), 'two'), { integration: 'test_legacy', source_id: 'b' });
    expect(await runNext()).toMatchObject({ status: 'FAILED' });

    await EnvEntryModel.updateOne({ _id: entry._id }, { $set: { 'config.external_fallback_enabled': true, 'config.fallback_provider': 'SARVAM' } });
    await call(await upload(idOf(admin), 'three'), { integration: 'test_legacy', source_id: 'c' });
    expect(await runNext()).toMatchObject({ status: 'FAILED' });

    const { revision } = await speechSettingsService.getWithRevision();
    await speechSettingsService.updateIntegration('test_legacy', { enabled: true, provider: 'AUTO', allow_external: true, analyze: false }, revision, 'u');
    await call(await upload(idOf(admin), 'four'), { integration: 'test_legacy', source_id: 'd' });
    expect(await runNext()).toMatchObject({ status: 'COMPLETED', provider: 'SARVAM' });
  });

  it('are listed with why one cannot be used', async () => {
    expect(await Query.getTranscriptionProviders({}, {}, admin)).toEqual([
      expect.objectContaining({ key: 'LOCAL_WHISPER', external: false, available: false, unavailable_reason: 'DISABLED' }),
      expect.objectContaining({ key: 'SARVAM', external: true, unavailable_reason: 'NO_KEY' }),
      expect.objectContaining({ key: 'OPENAI', external: true, unavailable_reason: 'NO_KEY' }),
    ]);
    expect(await Query.speechAvailability({}, { integration: 'test_call' }, stranger)).toMatchObject({ enabled: true, available: false, max_file_mb: 100, max_duration_minutes: 120 });
    expect(await Query.speechAvailability({}, { integration: 'nope' }, stranger)).toMatchObject({ enabled: false, available: false });
    await configure();
    expect(await Query.speechAvailability({}, { integration: 'test_call' }, stranger)).toMatchObject({ available: true });
  });

  it('usage adds up, and only staff who run it see it', async () => {
    await configure();
    await call(await upload(idOf(admin)));
    await runNext();
    expect(await Query.speechUsage({}, { days: 7 }, admin)).toMatchObject({ days: 7, jobs: 1, completed: 1, failed: 0, audio_minutes: 0.1, paid_rate_usd: null, cost_avoided_usd: null, by_provider: [expect.objectContaining({ key: 'LOCAL_WHISPER', total: 1 })] });
    expect(() => Query.speechUsage({}, {}, stranger)).toThrow('Access Denied');
  });
});

describe('retention', () => {
  it('removes words by age, then the row, and everything of one source on request', async () => {
    await configure();
    await call(await upload(idOf(admin)));
    await runNext();
    expect(await purgeExpired()).toEqual({ transcripts: 0, jobs: 0 });
    expect(await purgeExpired(Date.now() + 366 * 86_400_000)).toEqual({ transcripts: 1, jobs: 1 });
    await call(await upload(idOf(admin)));
    await runNext();
    await AnalysisModel.create({ transcript_id: (await TranscriptModel.findOne())!._id, job_id: new Types.ObjectId(), status: 'READY' });
    expect(await forgetSource('test_call', 'call-1')).toBe(1);
    expect([await TranscriptModel.countDocuments(), await SpeechJobModel.countDocuments(), await AnalysisModel.countDocuments()]).toEqual([0, 0, 0]);
  });
});

describe('running the engine', () => {
  const tech = whisperResolvers;

  it('health says what is wrong, and never carries the key', async () => {
    expect(await tech.Query.whisperHealth({}, {}, admin)).toMatchObject({ problem: 'DISABLED', enabled: false });
    const entry = await configure();
    const health = await tech.Query.whisperHealth({}, {}, admin);
    expect(health).toMatchObject({ problem: '', active_model: 'small', version: '1.0.0' });
    expect(JSON.stringify(health)).not.toContain(KEY);
    fake.ready = false;
    expect(await tech.Query.whisperHealth({}, {}, admin)).toMatchObject({ problem: 'NOT_READY', not_ready_reason: 'MODEL_NOT_INSTALLED' });
    expect(await tech.Mutation.whisperTestConnection({}, {}, admin)).toMatchObject({ ok: false, message: expect.stringContaining('not ready') });
    await EnvEntryModel.updateOne({ _id: entry._id }, { $set: { 'config.internal_api_key': 'wrong' } });
    expect(await tech.Query.whisperHealth({}, {}, admin)).toMatchObject({ problem: 'UNREACHABLE' });
    expect(await tech.Mutation.whisperTestConnection({}, {}, admin)).toMatchObject({ ok: false, latency_ms: null });
  });

  it('is for the people who run it', async () => {
    for (const run of [tech.Query.whisperMetrics, tech.Query.whisperModels] as ((p: unknown, a: never, c: GraphQLContext) => Promise<unknown>)[]) {
      await expect(run({}, {} as never, person(['AI_MANAGER']))).rejects.toThrow('Access Denied');
    }
    await expect(tech.Mutation.rotateWhisperKey({}, {}, stranger)).rejects.toThrow('Access Denied');
    await expect(tech.Mutation.updateSpeechSettings({}, { input: {}, revision: 0 }, stranger)).rejects.toThrow('Access Denied');
  });

  it('models are listed, switched, timed and removed, with the engine’s own refusals', async () => {
    await configure();
    expect(await tech.Query.whisperModels({}, {}, admin)).toHaveLength(1);
    expect(await tech.Query.whisperMetrics({}, {}, admin)).toMatchObject({ completed: 2, audio_minutes: 2, events: [expect.objectContaining({ reason: 'CPU' })] });
    await expect(tech.Mutation.activateWhisperModel({}, { name: 'medium' }, admin)).rejects.toThrow('Download the medium model first');
    await expect(tech.Mutation.activateWhisperModel({}, { name: '../x' }, admin)).rejects.toThrow('model must be one of');
    await tech.Mutation.activateWhisperModel({}, { name: 'turbo' }, admin);
    expect((await EnvEntryModel.findOne().lean())?.config).toMatchObject({ model: 'turbo' });
    expect(await tech.Mutation.downloadWhisperModel({}, { name: 'tiny' }, admin)).toBe(true);
    expect(await tech.Mutation.removeWhisperModel({}, { name: 'tiny' }, admin)).toBe(true);
    expect(await tech.Mutation.benchmarkWhisperModel({}, { name: 'small', file_id: await upload(idOf(admin)) }, admin)).toMatchObject({ real_time_factor: 0.2 });
  });

  it('a new key is made here, told to the container, and kept in the portal', async () => {
    await configure();
    expect(await tech.Mutation.rotateWhisperKey({}, {}, admin)).toBe(true);
    const config = (await EnvEntryModel.findOne().lean())?.config as Record<string, string>;
    expect(config.internal_api_key).toBe(fake.key);
    expect(fake.key).not.toBe(KEY);
    expect(fake.key.length).toBeGreaterThanOrEqual(43);
    await EnvEntryModel.deleteMany({});
    await expect(tech.Mutation.rotateWhisperKey({}, {}, admin)).rejects.toThrow('Add a Whisper entry');
  });

  it('settings are checked, versioned and pushed', async () => {
    await configure();
    const settings = await tech.Query.speechSettings({}, {}, admin);
    const { provider_priority, vocabulary, candidate_languages, transcript_retention_days, job_retention_days, redact_sensitive, engine, criteria } = settings;
    const input = { provider_priority, vocabulary, candidate_languages, transcript_retention_days, job_retention_days, redact_sensitive, engine: { ...engine, beam_size: 2 }, criteria };
    const saved = await tech.Mutation.updateSpeechSettings({}, { input, revision: settings.revision }, admin);
    expect(saved).toMatchObject({ revision: 1, engine: { beam_size: 2 } });
    expect(fake.config).toMatchObject({ beam_size: 2, max_queue_size: 50 });
    await expect(tech.Mutation.updateSpeechSettings({}, { input, revision: 0 }, admin)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    const heavy = { ...input, criteria: criteria.map((row) => ({ ...row, weight: 50 })) };
    await expect(tech.Mutation.updateSpeechSettings({}, { input: heavy, revision: 1 }, admin)).rejects.toMatchObject({ extensions: { errors: [expect.stringContaining('add up to 100')] } });
    const one = await tech.Mutation.updateSpeechIntegration({}, { key: 'test_call', input: { enabled: true, provider: 'LOCAL_WHISPER', allow_external: false, analyze: true }, revision: 1 }, admin);
    expect(one.integrations.find((row) => row.key === 'test_call')).toMatchObject({ provider: 'LOCAL_WHISPER', analyze: true, read_roles: ['CRM_MANAGER'] });
    await expect(tech.Mutation.updateSpeechIntegration({}, { key: 'nope', input: {}, revision: 2 }, admin)).rejects.toThrow('Unknown integration');
  });
});

describe('the first start', () => {
  afterEach(() => {
    delete process.env.WHISPER_INTERNAL_URL;
    delete process.env.WHISPER_BOOTSTRAP_KEY;
    delete process.env.APP_ENV;
  });

  it.each([
    ['staging', true],
    ['production', false],
  ])('in %s makes one entry with its own key, on: %s', async (env, enabled) => {
    process.env.WHISPER_INTERNAL_URL = fake.url;
    process.env.APP_ENV = env;
    expect(await ensureWhisperEntry()).toBe(true);
    expect(await ensureWhisperEntry()).toBe(false);
    const config = (await EnvEntryModel.findOne({ category: 'WHISPER' }).lean())?.config as Record<string, unknown>;
    expect(config).toMatchObject({ enabled, model: 'turbo' });
    expect(String(config.internal_api_key).length).toBeGreaterThanOrEqual(43);
  });

  it('gives the container the portal’s key with the one the deploy left, then the settings, once', async () => {
    process.env.WHISPER_BOOTSTRAP_KEY = 'b'.repeat(40);
    fake.key = 'b'.repeat(40);
    await configure();
    expect(await syncWhisper()).toBe(true);
    expect(fake.key).toBe(KEY);
    expect(fake.config).toMatchObject({ max_concurrent_jobs: 1, idle_unload_minutes: 30 });
    expect(await syncWhisper()).toBe(false);
  });

  it('does nothing without a container, and the sweep survives one that is down', async () => {
    expect(await ensureWhisperEntry()).toBe(false);
    expect(await syncWhisper()).toBe(false);
    await configure({ base_url: 'http://127.0.0.1:1' });
    await expect(sweepSpeech()).resolves.toBeUndefined();
  });
});
