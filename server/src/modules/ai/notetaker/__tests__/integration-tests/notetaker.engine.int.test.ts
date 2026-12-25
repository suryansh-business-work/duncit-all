/**
 * The Notetaker engine against a real database and a real private folder: the
 * clock queues due meetings, sends the bot only when the host can take it,
 * follows it through admission and recording, brings every piece of audio home
 * to be transcribed, writes notes once everything is transcribed, and deletes
 * audio and old meetings on time. The worker, the host readings, the speech
 * queue and the AI are stubbed at their edges.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';

const mockHost = { cpu: 10, memory: 40, freeBytes: 200 * 1024 ** 3 };
jest.mock('@modules/platform/tech/tech.service', () => ({
  cpuUsagePercent: jest.fn(async () => mockHost.cpu),
  buildMemory: jest.fn(() => ({ usagePercent: mockHost.memory })),
  buildDisk: jest.fn(async () => ({ freeBytes: mockHost.freeBytes })),
}));
jest.mock('../../notetaker.worker.client', () => ({
  ...jest.requireActual('../../notetaker.worker.client'),
  isWorkerConfigured: jest.fn(),
  meetingWorker: { load: jest.fn(), login: jest.fn(), checkLogin: jest.fn(), start: jest.fn(), session: jest.fn(), leave: jest.fn(), segment: jest.fn(), dropSegment: jest.fn(), close: jest.fn() },
}));
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ ...jest.requireActual('@modules/ai/speech/job/speech.jobs'), enqueueTranscription: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ ...jest.requireActual('@modules/ai/prompt/prompt.service'), resolvePrompt: jest.fn() }));
jest.mock('../../notetaker.calendar', () => ({ syncAllCalendars: jest.fn() }));
jest.mock('@services/email/email.service', () => ({ sendHtmlEmail: jest.fn(async () => ({})) }));

import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { openaiChat } from '@services/openai/openai.client';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { logs } from '@observability/log';
import { isWorkerConfigured, meetingWorker, WorkerRefusal, type WorkerSession } from '../../notetaker.worker.client';
import { syncAllCalendars } from '../../notetaker.calendar';
import { NotetakerMeetingModel } from '../../notetaker.model';
import { NotetakerDeliveryModel } from '../../notetakerDelivery.model';
import { NotetakerSettingsModel, NOTETAKER_DEFAULTS, type NotetakerSettingsValues } from '../../notetakerSettings.model';
import { notetakerSettingsService } from '../../notetakerSettings.service';
import { expireQueued, follow, followLive, joinBlocker, queueDue, startNext, tick } from '../../notetaker.runner';
import { applyRetention, deleteAudio, finishProcessing, makeNotes, purgeMeeting } from '../../notetaker.finish';
import { canReadSegment, onSegmentCompleted, onSegmentFailed, storeAndTranscribe } from '../../notetaker.speech';
import { meetingLines } from '../../notetaker.transcript';
import { writeNotes } from '../../notetaker.notes';
import { runNotetakerTick, startNotetakerScheduler } from '../../notetaker.scheduler';
import { notetakerHealth } from '../../notetaker.health';
import { createMeeting, OWNER, piece, reloadMeeting } from '../notetaker.fixtures';

const worker = meetingWorker as jest.Mocked<typeof meetingWorker>;
const chat = openaiChat as jest.Mock;
const prompt = resolvePrompt as jest.Mock;
const enqueue = enqueueTranscription as jest.Mock;

const ON: NotetakerSettingsValues = { ...NOTETAKER_DEFAULTS, enabled: true };
const IDLE = { active: 0, max: 1, cpu_percent: 1, memory_percent: 10, disk_free_gb: 100 };
const NOTES_JSON = JSON.stringify({ summary: 'Agreed.', decisions: ['Ship'], action_items: [], blockers: [], requirements: [], objections: [], commitments: [], follow_ups: [], completed_work: [], outputs: [] });

let dir = '';
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notetaker-'));
  process.env.VPS_PRIVATE_DIR = dir;
});
afterAll(() => {
  delete process.env.VPS_PRIVATE_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  mockHost.cpu = 10;
  mockHost.memory = 40;
  worker.load.mockResolvedValue(IDLE);
  worker.login.mockResolvedValue({ state: 'SIGNED_IN', checked_at: '2026-12-25T06:00:00.000Z' });
  worker.checkLogin.mockResolvedValue({ state: 'SIGNED_IN', checked_at: null });
  prompt.mockResolvedValue({ content: 'PROMPT', model: '' });
  chat.mockResolvedValue({ ok: true, content: NOTES_JSON, model: 'm', usage: {} });
});

const session = (over: Partial<WorkerSession> = {}): WorkerSession => ({
  id: 's',
  state: 'IN_MEETING',
  reason_code: null,
  reason: null,
  participants: 3,
  started_at: null,
  admitted_at: '2026-12-01T10:00:00.000Z',
  ended_at: null,
  recorded_seconds: 61.4,
  segments: [],
  ...over,
});

const transcript = (over: Record<string, unknown> = {}) =>
  TranscriptModel.create({ job_id: new Types.ObjectId(), integration: 'notetaker', provider: 'LOCAL_WHISPER', ...over });

describe('settings', () => {
  it('starts from the defaults, off', async () => {
    const settings = await notetakerSettingsService.get();
    expect(settings.enabled).toBe(false);
    expect(settings.sources.map((s) => s.bot_name)).toEqual(['Duncit AI Note Taker', 'Duncit CRM Note Taker', 'Duncit Onboarding Note Taker', 'Duncit Employee Note Taker']);
    expect(settings.updated_at).toBeNull();
  });

  it('saves valid values and keeps the default row of a console left out', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    await notetakerSettingsService.update({ ...rest, enabled: true, sources: [{ source: 'CRM', enabled: false, bot_name: 'Sales bot' }] }, 'tech-1');
    const { settings, row, on } = await notetakerSettingsService.source('CRM');
    expect(settings.enabled).toBe(true);
    expect(row).toEqual(expect.objectContaining({ source: 'CRM', enabled: false, bot_name: 'Sales bot' }));
    expect(on).toBe(false);
    expect((await notetakerSettingsService.source('AI')).on).toBe(true);
    expect(sources).toHaveLength(4);
    expect((await NotetakerSettingsModel.findOne({ key: 'default' }).lean())?.updated_by).toBe('tech-1');
  });

  it('saves the deeper settings of a console, keeps what a later save leaves out, and stores WhatsApp numbers as digits', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    const rule = { id: 'ops-mail', label: 'Minutes', enabled: true, channel: 'EMAIL', content: 'MOM', targets: ['ops@duncit.com'], include_owner: false, trigger: 'AFTER_NOTES', schedule: 'NOW', delay_minutes: 30, at_time: '18:00', whatsapp_campaign: '' };
    const wa = { ...rule, id: 'wa', channel: 'WHATSAPP', targets: ['+91 98765-43210'], whatsapp_campaign: 'notetaker_mom' };
    const crm = sources[1];
    await notetakerSettingsService.update(
      { ...rest, sources: [{ ...crm, language: 'hi', notes_language: 'hinglish', consent_message: 'Recording', mom_sections: ['summary', 'decisions'], deliveries: [rule, wa] }] },
      'tech-1'
    );
    const saved = (await notetakerSettingsService.source('CRM')).row;
    expect(saved).toMatchObject({ language: 'hi', notes_language: 'hinglish', consent_message: 'Recording', mom_sections: ['summary', 'decisions'] });
    expect(saved.deliveries.map((d) => d.targets)).toEqual([['ops@duncit.com'], ['919876543210']]);
    await notetakerSettingsService.update({ ...rest, sources: [{ source: 'CRM', enabled: false, bot_name: 'Sales bot' }] }, 'tech-1');
    expect((await notetakerSettingsService.source('CRM')).row).toMatchObject({ enabled: false, bot_name: 'Sales bot', language: 'hi', notes_language: 'hinglish', deliveries: [expect.objectContaining({ id: 'ops-mail' }), expect.objectContaining({ id: 'wa' })] });
    expect((await notetakerSettingsService.source('AI')).row).toMatchObject({ language: '', notes_language: 'same', consent_message: '', deliveries: [] });
  });

  it('gives a console saved before the deeper settings existed their defaults', async () => {
    await NotetakerSettingsModel.create({ key: 'default', values: { enabled: true, sources: [{ source: 'AI', enabled: true, bot_name: 'Old bot' }] } });
    expect((await notetakerSettingsService.source('AI')).row).toEqual({ ...NOTETAKER_DEFAULTS.sources[0], bot_name: 'Old bot' });
  });

  it('refuses a language that is not on the list, an empty or repeated section list, and a rule that cannot be carried out', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    const save = (over: Record<string, unknown>) => notetakerSettingsService.update({ ...rest, sources: [{ ...sources[0], ...over }] }, 't');
    await expect(save({ language: 'klingon' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(save({ notes_language: 'fr' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(save({ mom_sections: [] })).rejects.toMatchObject({ extensions: { errors: [expect.stringContaining('at least one section')] } });
    await expect(save({ mom_sections: ['summary', 'summary'] })).rejects.toMatchObject({ extensions: { errors: [expect.stringContaining('Each section may appear once')] } });
    await expect(save({ deliveries: [{ ...{ id: 'ops-mail', label: 'Minutes', enabled: true, channel: 'EMAIL', content: 'MOM', targets: ['ops@duncit.com'], include_owner: false, trigger: 'AFTER_NOTES', schedule: 'NOW', delay_minutes: 30, at_time: '18:00', whatsapp_campaign: '' }, targets: ['not-an-email'] }] })).rejects.toMatchObject({ extensions: { errors: [expect.stringContaining('not an email address')] } });
  });

  it('refuses limits outside their range and a console listed twice', async () => {
    await expect(notetakerSettingsService.update({ ...NOTETAKER_DEFAULTS, max_concurrent: 9 }, 't')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    const twice = [NOTETAKER_DEFAULTS.sources[0], NOTETAKER_DEFAULTS.sources[0]];
    await expect(notetakerSettingsService.update({ ...NOTETAKER_DEFAULTS, sources: twice }, 't')).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', errors: [expect.stringContaining('Each console may appear once.')] },
    });
  });
});

describe('queue and join', () => {
  it('queues due auto-join meetings of consoles that are on, and nothing else', async () => {
    const soon = new Date(Date.now() + 30_000);
    const due = await createMeeting({ scheduled_at: soon });
    const later = await createMeeting({ scheduled_at: new Date(Date.now() + 3_600_000) });
    const manual = await createMeeting({ scheduled_at: soon, auto_join: false });
    const off = await createMeeting({ source: 'CRM', scheduled_at: soon });
    const settings = { ...ON, sources: ON.sources.map((s) => (s.source === 'CRM' ? { ...s, enabled: false } : s)) };
    expect(await queueDue(settings)).toBe(1);
    expect((await reloadMeeting(due._id)).status).toBe('QUEUED');
    for (const m of [later, manual, off]) expect((await reloadMeeting(m._id)).status).toBe('SCHEDULED');
  });

  it('does nothing with an empty queue', async () => {
    expect(await startNext(ON)).toBe('NOTHING');
  });

  it('waits while the host is under pressure or the worker cannot be read', async () => {
    const m = await createMeeting({ status: 'QUEUED' });
    mockHost.cpu = 95;
    expect(await startNext(ON)).toBe('PAUSED');
    mockHost.cpu = 10;
    worker.load.mockRejectedValueOnce(new Error('down'));
    const warn = jest.spyOn(logs.server, 'warn');
    expect(await joinBlocker(ON)).toBe('The meeting worker is not reachable.');
    expect(warn).toHaveBeenCalledWith('notetaker', 'worker-load', expect.anything());
    expect((await reloadMeeting(m._id)).status).toBe('QUEUED');
    expect(worker.start).not.toHaveBeenCalled();
  });

  it('says on the waiting meeting why it waits, once per wait, whatever held it back', async () => {
    const m = await createMeeting({ status: 'QUEUED', scheduled_at: new Date() });
    mockHost.cpu = 95;
    expect(await startNext(ON)).toBe('PAUSED');
    mockHost.cpu = 96;
    expect(await startNext(ON)).toBe('PAUSED');
    const held = (await reloadMeeting(m._id)).events.filter((e) => e.action === 'WAITING');
    expect(held).toHaveLength(1);
    expect(held[0]).toMatchObject({ by: 'system', note: 'The server CPU is at 95% (limit 85%).' });
    const refused = await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() - 60_000) });
    mockHost.cpu = 10;
    worker.start.mockRejectedValue(new WorkerRefusal('AT_CAPACITY', 'The worker is full.', 429));
    expect(await startNext(ON)).toBe('PAUSED');
    expect(await startNext(ON)).toBe('PAUSED');
    worker.start.mockReset();
    expect((await reloadMeeting(refused._id)).events.filter((e) => e.action === 'WAITING').map((e) => e.note)).toEqual(['The worker is full.']);
  });

  it('fails a meeting that waited past its time, with the reason it was held back, and leaves the rest', async () => {
    const old = new Date(Date.now() - 31 * 60_000);
    const held = await createMeeting({ status: 'QUEUED', scheduled_at: old, events: [{ at: old, action: 'WAITING', by: 'system', note: 'The meeting worker is not reachable.' }] });
    const bare = await createMeeting({ status: 'QUEUED', scheduled_at: old });
    const fresh = await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() - 29 * 60_000) });
    const scheduled = await createMeeting({ status: 'SCHEDULED', scheduled_at: old });
    const recording = await createMeeting({ status: 'RECORDING', scheduled_at: old });
    expect(await expireQueued()).toBe(2);
    const failed = await reloadMeeting(held._id);
    expect(failed).toMatchObject({ status: 'FAILED', failure_code: 'QUEUE_EXPIRED', failure_reason: 'The bot could not join: the meeting waited 30 minutes in the queue. The meeting worker is not reachable.' });
    // The owner is told why, and that is on the meeting too.
    expect(failed.events.slice(-2)).toMatchObject([{ action: 'FAILED', by: 'system' }, { action: 'ALERTED', by: 'system' }]);
    expect((await reloadMeeting(bare._id)).failure_reason).toBe('The bot could not join: the meeting waited 30 minutes in the queue.');
    expect([(await reloadMeeting(fresh._id)).status, (await reloadMeeting(scheduled._id)).status, (await reloadMeeting(recording._id)).status]).toEqual(['QUEUED', 'SCHEDULED', 'RECORDING']);
    expect(await expireQueued()).toBe(0);
  });

  it('does not fail a meeting that was sent to the bot while the expiry was looking', async () => {
    const m = await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() - 31 * 60_000) });
    const snapshot = await NotetakerMeetingModel.findById(m._id).lean();
    await NotetakerMeetingModel.updateOne({ _id: m._id }, { $set: { status: 'JOINING' } });
    const find = jest.spyOn(NotetakerMeetingModel, 'find').mockReturnValueOnce({ lean: async () => [snapshot] } as never);
    expect(await expireQueued()).toBe(0);
    find.mockRestore();
    expect((await reloadMeeting(m._id)).status).toBe('JOINING');
  });

  it('sends the bot to the oldest queued meeting under its console name', async () => {
    const first = await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() - 60_000), join_attempts: 1 });
    await createMeeting({ status: 'QUEUED', scheduled_at: new Date() });
    worker.start.mockResolvedValueOnce(session());
    expect(await startNext(ON)).toBe('STARTED');
    expect(worker.start).toHaveBeenCalledWith({
      id: `${String(first._id)}-2`,
      meeting_url: 'https://meet.google.com/abc-defg-hij',
      display_name: 'Duncit AI Note Taker',
      max_minutes: 120,
      segment_seconds: 300,
      alone_minutes: 3,
      starts_at: new Date(first.scheduled_at as Date).toISOString(),
      wait_minutes: 15,
      admission_timeout_seconds: 900,
      silence_minutes: 15,
      silence_warning_minutes: 1,
      silence_message: NOTETAKER_DEFAULTS.silence_message,
      consent_message: NOTETAKER_DEFAULTS.consent_message,
    });
    const after = await reloadMeeting(first._id);
    expect(after).toMatchObject({ status: 'JOINING', session_id: `${String(first._id)}-2`, join_attempts: 2 });
    expect(after.events.at(-1)).toMatchObject({ action: 'JOIN', note: 'Joining as "Duncit AI Note Taker".' });
  });

  it('says the console’s own consent line when it has one, and the engine’s when it has none', async () => {
    await createMeeting({ source: 'CRM', status: 'QUEUED', scheduled_at: new Date() });
    worker.start.mockResolvedValueOnce(session());
    const own = { ...ON, sources: ON.sources.map((s) => (s.source === 'CRM' ? { ...s, consent_message: 'Namaste, this call is recorded.' } : s)) };
    await startNext(own);
    expect(worker.start).toHaveBeenCalledWith(expect.objectContaining({ consent_message: 'Namaste, this call is recorded.' }));
  });

  it('keeps the meeting queued when the worker is full, out of disk or unreachable', async () => {
    const m = await createMeeting({ status: 'QUEUED' });
    for (const code of ['AT_CAPACITY', 'DISK_FULL', 'UNREACHABLE']) {
      worker.start.mockRejectedValueOnce(new WorkerRefusal(code, code, 429));
      expect(await startNext(ON)).toBe('PAUSED');
    }
    expect((await reloadMeeting(m._id)).status).toBe('QUEUED');
  });

  it('fails the meeting when the worker refuses it for good', async () => {
    const m = await createMeeting({ status: 'QUEUED' });
    worker.start.mockRejectedValueOnce(new WorkerRefusal('BAD_URL', 'Not a Meet link.', 400));
    expect(await startNext(ON)).toBe('STARTED');
    expect(await reloadMeeting(m._id)).toMatchObject({ status: 'FAILED', failure_code: 'START_FAILED', failure_reason: 'Not a Meet link.', join_attempts: 1 });
    const other = await createMeeting({ status: 'QUEUED' });
    worker.start.mockRejectedValueOnce('boom');
    await startNext(ON);
    expect((await reloadMeeting(other._id)).failure_reason).toBe('The bot could not be started.');
  });
});

describe('following the bot', () => {
  it('brings each ready piece home, transcribes it, and records admission once', async () => {
    const m = await createMeeting({ status: 'JOINING', session_id: 's', language: 'hi' });
    worker.session.mockResolvedValue(
      session({
        segments: [
          { index: 1, seconds: 20, bytes: 9, ready: false },
          { index: 0, seconds: 300, bytes: 9, ready: true },
        ],
      })
    );
    worker.segment.mockResolvedValue(Buffer.from('RIFFDATA'));
    await follow(m);
    const after = await reloadMeeting(m._id);
    expect(after).toMatchObject({ status: 'RECORDING', participants: 3, duration_seconds: 61 });
    expect(after.admitted_at?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(after.segments).toEqual([expect.objectContaining({ index: 0, start_ms: 0, seconds: 300, status: 'TRANSCRIBING', file_id: `vps-private:notetaker-${String(m._id)}-0000.wav` })]);
    expect(fs.readFileSync(path.join(dir, `notetaker-${String(m._id)}-0000.wav`), 'utf8')).toBe('RIFFDATA');
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ integration: 'notetaker', source_id: `${String(m._id)}:0`, media: { kind: 'PRIVATE_FILE', value: after.segments[0].file_id }, options: { language: 'hi' } }));
    expect(worker.dropSegment).toHaveBeenCalledWith('s', 0);
    expect(after.events.map((e) => e.action)).toEqual(['ADMITTED']);

    worker.session.mockResolvedValue(session({ admitted_at: null, segments: [{ index: 0, seconds: 300, bytes: 9, ready: true }, { index: 1, seconds: 20, bytes: 9, ready: true }] }));
    await follow(after);
    const again = await reloadMeeting(m._id);
    expect(again.segments.map((s) => [s.index, s.start_ms])).toEqual([
      [0, 0],
      [1, 300_000],
    ]);
    expect(worker.segment).toHaveBeenCalledTimes(2);
    expect(again.events.map((e) => e.action)).toEqual(['ADMITTED']);
    expect(again.admitted_at?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });

  it('marks admission now when the worker does not say when', async () => {
    const m = await createMeeting({ status: 'WAITING_ADMISSION', session_id: 's' });
    worker.session.mockResolvedValueOnce(session({ admitted_at: null }));
    await follow(m);
    expect((await reloadMeeting(m._id)).admitted_at).toBeInstanceOf(Date);
  });

  it('shows joining and waiting for the host, with one event for the wait', async () => {
    const m = await createMeeting({ status: 'JOINING', session_id: 's' });
    worker.session.mockResolvedValueOnce(session({ state: 'LAUNCHING' }));
    await follow(m);
    expect((await reloadMeeting(m._id)).status).toBe('JOINING');
    worker.session.mockResolvedValue(session({ state: 'WAITING_ADMISSION' }));
    await follow(await reloadMeeting(m._id));
    await follow(await reloadMeeting(m._id));
    const after = await reloadMeeting(m._id);
    expect(after.status).toBe('WAITING_ADMISSION');
    expect(after.events.map((e) => e.action)).toEqual(['WAITING_ADMISSION']);
    worker.session.mockResolvedValueOnce(session({ state: 'JOINING' }));
    await follow(after);
    expect((await reloadMeeting(m._id)).status).toBe('JOINING');
  });

  it('asks the bot to leave when a stop was requested, then processes and closes', async () => {
    const m = await createMeeting({ status: 'RECORDING', session_id: 's', stop_requested: true });
    worker.leave.mockResolvedValueOnce(session({ state: 'LEFT', ended_at: '2026-12-01T11:00:00.000Z', reason: 'Stopped by Ravi' }));
    await follow(m);
    expect(worker.leave).toHaveBeenCalledWith('s');
    expect(worker.session).not.toHaveBeenCalled();
    expect(worker.close).toHaveBeenCalledWith('s');
    const after = await reloadMeeting(m._id);
    expect(after.status).toBe('PROCESSING');
    expect(after.ended_at?.toISOString()).toBe('2026-12-01T11:00:00.000Z');
    expect(after.events.at(-1)).toMatchObject({ action: 'LEFT', note: 'Stopped by Ravi' });
  });

  it('ends now when the worker gives no end time', async () => {
    const m = await createMeeting({ status: 'RECORDING', session_id: 's' });
    worker.session.mockResolvedValueOnce(session({ state: 'LEFT' }));
    await follow(m);
    expect((await reloadMeeting(m._id)).ended_at).toBeInstanceOf(Date);
  });

  it('fails a bot that never got in, with the worker reason or a plain default', async () => {
    const m = await createMeeting({ status: 'WAITING_ADMISSION', session_id: 's' });
    worker.session.mockResolvedValueOnce(session({ state: 'FAILED', reason_code: 'NOT_ADMITTED', reason: 'Nobody let the bot in.' }));
    await follow(m);
    expect(await reloadMeeting(m._id)).toMatchObject({ status: 'FAILED', failure_code: 'NOT_ADMITTED', failure_reason: 'Nobody let the bot in.', ended_at: null });
    expect(worker.close).toHaveBeenCalledWith('s');
    const bare = await createMeeting({ status: 'JOINING', session_id: 's2' });
    worker.session.mockResolvedValueOnce(session({ id: 's2', state: 'FAILED', ended_at: '2026-12-01T10:05:00.000Z' }));
    await follow(bare);
    expect(await reloadMeeting(bare._id)).toMatchObject({ status: 'FAILED', failure_code: 'FAILED', failure_reason: 'The bot could not join.' });
  });

  it('keeps what was recorded when the bot fails after admission', async () => {
    const m = await createMeeting({ status: 'RECORDING', session_id: 's', segments: [piece(0, { status: 'DONE' })] });
    worker.session.mockResolvedValueOnce(session({ state: 'FAILED', reason: 'Chrome crashed.' }));
    await follow(m);
    expect(await reloadMeeting(m._id)).toMatchObject({ status: 'PROCESSING', failure_reason: 'Chrome crashed.' });
    const silent = await createMeeting({ status: 'RECORDING', session_id: 's3', segments: [piece(0)] });
    worker.session.mockResolvedValueOnce(session({ id: 's3', state: 'FAILED', ended_at: '2026-12-01T10:30:00.000Z' }));
    await follow(silent);
    const after = await reloadMeeting(silent._id);
    expect(after.failure_reason).toBe('');
    expect(after.ended_at?.toISOString()).toBe('2026-12-01T10:30:00.000Z');
  });

  it('treats a session the worker forgot as lost, keeping any audio', async () => {
    const empty = await createMeeting({ status: 'RECORDING', session_id: 'gone' });
    const recorded = await createMeeting({ status: 'RECORDING', session_id: 'gone', segments: [piece(0)] });
    worker.session.mockRejectedValue(new WorkerRefusal('NOT_FOUND', 'No such session.', 404));
    await follow(empty);
    await follow(recorded);
    expect(await reloadMeeting(empty._id)).toMatchObject({ status: 'FAILED', failure_code: 'WORKER_LOST' });
    expect(await reloadMeeting(recorded._id)).toMatchObject({ status: 'PROCESSING', failure_reason: 'The meeting worker restarted and lost this meeting.' });
  });

  it('logs one meeting’s trouble and still follows the others', async () => {
    const broken = await createMeeting({ status: 'RECORDING', session_id: 'a' });
    const fine = await createMeeting({ status: 'JOINING', session_id: 'b' });
    worker.session.mockImplementation(async (id: string) => {
      if (id === 'a') throw new WorkerRefusal('UNREACHABLE', 'down', 503);
      return session({ id, state: 'WAITING_ADMISSION' });
    });
    const error = jest.spyOn(logs.server, 'error');
    await followLive();
    expect(error).toHaveBeenCalledWith('notetaker', 'follow', expect.objectContaining({ meeting_id: String(broken._id) }));
    expect((await reloadMeeting(broken._id)).status).toBe('RECORDING');
    expect((await reloadMeeting(fine._id)).status).toBe('WAITING_ADMISSION');
  });

  it('only follows while switched off, and also queues and joins once on', async () => {
    const due = await createMeeting({ scheduled_at: new Date() });
    await tick();
    expect((await reloadMeeting(due._id)).status).toBe('SCHEDULED');
    await NotetakerSettingsModel.create({ key: 'default', values: ON });
    worker.start.mockResolvedValueOnce(session());
    await tick();
    expect((await reloadMeeting(due._id)).status).toBe('JOINING');
  });

  it('lets a long-waiting meeting expire on the same tick, before the bot is sent to anyone', async () => {
    await NotetakerSettingsModel.create({ key: 'default', values: ON });
    const stale = await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() - 45 * 60_000) });
    const live = await createMeeting({ status: 'QUEUED', scheduled_at: new Date() });
    worker.start.mockResolvedValueOnce(session());
    await tick();
    expect((await reloadMeeting(stale._id)).failure_code).toBe('QUEUE_EXPIRED');
    expect((await reloadMeeting(live._id)).status).toBe('JOINING');
    expect(worker.start).toHaveBeenCalledTimes(1);
  });
});

describe('speech integration', () => {
  it('marks a piece done or failed from its speech job, and ignores foreign ids', async () => {
    const m = await createMeeting({ segments: [piece(0, { status: 'TRANSCRIBING' }), piece(1, { status: 'TRANSCRIBING' })] });
    const job = (index: number) => ({ source_id: `${String(m._id)}:${index}` }) as never;
    await onSegmentCompleted(job(0), { transcript_id: 't-1' } as never);
    await onSegmentFailed(job(1), 'Audio was empty.');
    await onSegmentFailed({ source_id: 'nope' } as never, 'x');
    const after = await reloadMeeting(m._id);
    expect(after.segments.map((s) => [s.status, s.transcript_id, s.error])).toEqual([
      ['DONE', 't-1', ''],
      ['FAILED', '', 'Audio was empty.'],
    ]);
  });

  it('lets a transcript be read by whoever may read the meeting', async () => {
    const m = await createMeeting({ source: 'EMPLOYEE' });
    const job = { source_id: `${String(m._id)}:0` } as never;
    expect(await canReadSegment({ id: String(OWNER), roles: ['EMPLOYEE'] }, job)).toBe(true);
    expect(await canReadSegment({ id: String(new Types.ObjectId()), roles: ['EMPLOYEE'] }, job)).toBe(false);
    expect(await canReadSegment({ id: String(OWNER), roles: ['CRM_MANAGER'] }, job)).toBe(false);
    expect(await canReadSegment({ id: String(OWNER), roles: ['EMPLOYEE'] }, { source_id: 'bad' } as never)).toBe(false);
    await expect(canReadSegment({ id: 'not-an-id', roles: ['EMPLOYEE'] }, job)).rejects.toThrow();
  });

  it('stores a piece privately and queues it in the meeting language', async () => {
    const m = await createMeeting({ language: 'en' });
    const fileId = await storeAndTranscribe(m, 7, Buffer.from('abc'));
    expect(fileId).toBe(`vps-private:notetaker-${String(m._id)}-0007.wav`);
    expect(enqueue).toHaveBeenCalledWith({
      integration: 'notetaker',
      source_id: `${String(m._id)}:7`,
      media: { kind: 'PRIVATE_FILE', value: fileId },
      requested_by: String(OWNER),
      file_name: `notetaker-${String(m._id)}-0007.wav`,
      mime_type: 'audio/wav',
      options: { language: 'en' },
    });
  });
});

describe('transcript and notes', () => {
  it('lays the pieces end to end, naming only speakers a person named', async () => {
    const first = await transcript({
      segments: [
        { start_ms: 1000, end_ms: 3000, text: ' Hello ', speaker: 'SPEAKER_00' },
        { start_ms: 4000, end_ms: 5000, text: '   ', speaker: null },
        { start_ms: 6000, end_ms: 8000, text: 'Price?', speaker: 'SPEAKER_01' },
      ],
      speaker_names: { SPEAKER_00: 'Asha' },
    });
    const second = await transcript({ text: 'Done for today', duration_ms: 9000 });
    const m = await createMeeting({
      segments: [
        piece(1, { transcript_id: String(second._id) }),
        piece(0, { transcript_id: String(first._id) }),
        piece(2, { transcript_id: String(new Types.ObjectId()) }),
        piece(3, { status: 'FAILED' }),
      ],
    });
    expect(await meetingLines(m)).toEqual([
      { start_ms: 1000, end_ms: 3000, speaker: 'Asha', text: 'Hello' },
      { start_ms: 6000, end_ms: 8000, speaker: '', text: 'Price?' },
      { start_ms: 300_000, end_ms: 309_000, speaker: '', text: 'Done for today' },
    ]);
    expect(await meetingLines({ segments: [] })).toEqual([]);
  });

  it('asks the console prompt with what is known about the meeting', async () => {
    const m = await createMeeting({ source: 'CRM', link: { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: 'x', label: 'Cafe X' } });
    const lines = [{ start_ms: 0, end_ms: 65_000, speaker: 'Asha', text: 'Hi' }];
    expect(await writeNotes(m, lines)).toEqual({ ok: true, notes: expect.objectContaining({ summary: 'Agreed.', decisions: ['Ship'] }) });
    expect(prompt).toHaveBeenCalledWith('notetaker.notes.crm', expect.objectContaining({ title: 'Weekly sync', linked: 'CRM venue_lead lead: Cafe X', duration: '00:01:05', transcript: '[00:00:00] Asha: Hi' }));
    expect(prompt.mock.calls[0][1].speakers).toMatch(/^Some lines start with who said them/);
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({ task: 'notetaker.notes', detail: 'CRM', json: true, user_id: String(OWNER), messages: [{ role: 'system', content: 'PROMPT' }] }));
  });

  it('tells the prompt which language the console wants the notes in', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    const lines = [{ start_ms: 0, end_ms: 1000, speaker: '', text: 'Namaste' }];
    await writeNotes(await createMeeting(), lines);
    await notetakerSettingsService.update({ ...rest, sources: [{ ...sources[0], notes_language: 'hi' }] }, 't');
    await writeNotes(await createMeeting(), lines);
    await notetakerSettingsService.update({ ...rest, sources: [{ ...sources[0], notes_language: 'hinglish' }] }, 't');
    await writeNotes(await createMeeting(), lines);
    await notetakerSettingsService.update({ ...rest, sources: [{ ...sources[0], notes_language: 'en' }] }, 't');
    await writeNotes(await createMeeting(), lines);
    const said = prompt.mock.calls.map((c) => c[1].notes_language as string);
    expect(said[0]).toMatch(/language the people mostly spoke/);
    expect(said[1]).toMatch(/Hindi, in Devanagari/);
    expect(said[2]).toMatch(/Hinglish/);
    expect(said[3]).toBe('Write the notes in clear English.');
  });

  it('labels onboarding, unlabelled and unlinked meetings and cuts the middle of a long one', async () => {
    const long = 'x'.repeat(70_000);
    const lines = [{ start_ms: 0, end_ms: 1000, speaker: '', text: long }];
    await writeNotes(await createMeeting({ source: 'ONBOARDING', link: { kind: 'ONBOARDING_MEETING', entity_type: '', entity_id: 'id-9', label: '' } }), lines);
    await writeNotes(await createMeeting(), lines);
    const [onboarding, plain] = prompt.mock.calls.map((c) => c[1]);
    expect(onboarding.linked).toBe('Onboarding meeting: id-9');
    expect(onboarding.speakers).toBe('Who said which line is NOT known. Never attribute a line to a person.');
    expect(onboarding.transcript).toContain('[… the middle of a long meeting was left out …]');
    expect(onboarding.transcript.length).toBeLessThanOrEqual(60_000);
    expect(plain.linked).toBe('none');
  });

  it('fails plainly with no speech, a refused call or an unreadable reply', async () => {
    const m = await createMeeting();
    expect(await writeNotes(m, [])).toEqual({ ok: false, message: 'Nothing was said that the transcription could hear, so there is nothing to take notes from.' });
    const line = [{ start_ms: 0, end_ms: 1, speaker: '', text: 'hi' }];
    chat.mockResolvedValueOnce({ ok: false, code: 'DISABLED', status: 403, message: 'AI notes are switched off.', model: '' });
    expect(await writeNotes(m, line)).toEqual({ ok: false, message: 'AI notes are switched off.' });
    chat.mockResolvedValueOnce({ ok: false, code: 'X', status: 500, message: '', model: '' });
    expect(await writeNotes(m, line)).toEqual({ ok: false, message: 'The notes could not be written.' });
    chat.mockResolvedValueOnce({ ok: true, content: 'not json', model: 'm', usage: {} });
    expect(await writeNotes(m, line)).toEqual({ ok: false, message: 'The AI answer could not be read. Try again.' });
  });
});

describe('finishing', () => {
  it('writes notes once every piece is settled, and leaves meetings still transcribing', async () => {
    const t = await transcript({ text: 'We ship Monday', duration_ms: 2000 });
    const ready = await createMeeting({ status: 'PROCESSING', segments: [piece(0, { transcript_id: String(t._id) }), piece(1, { status: 'FAILED' })] });
    const waiting = await createMeeting({ status: 'PROCESSING', segments: [piece(0, { status: 'TRANSCRIBING' })] });
    expect(await finishProcessing()).toBe(1);
    const done = await reloadMeeting(ready._id);
    expect(done).toMatchObject({ status: 'COMPLETED', notes_status: 'READY', notes: expect.objectContaining({ summary: 'Agreed.' }) });
    expect(done.events.at(-1)).toMatchObject({ action: 'NOTES_READY', by: 'system' });
    expect((await reloadMeeting(waiting._id)).status).toBe('PROCESSING');
  });

  it('plans the rules that send as soon as the notes are made, once, and not when the notes fail', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    await notetakerSettingsService.update({ ...rest, sources: [{ ...sources[0], deliveries: [{ id: 'ops-mail', label: 'Minutes', enabled: true, channel: 'EMAIL', content: 'MOM', targets: ['ops@duncit.com'], include_owner: false, trigger: 'AFTER_NOTES', schedule: 'NOW', delay_minutes: 30, at_time: '18:00', whatsapp_campaign: '' }] }] }, 't');
    const t = await transcript({ text: 'We ship Monday', duration_ms: 2000 });
    const m = await createMeeting({ status: 'PROCESSING', segments: [piece(0, { transcript_id: String(t._id) })] });
    await makeNotes(m);
    await makeNotes(await reloadMeeting(m._id));
    expect(await NotetakerDeliveryModel.find({ meeting_id: m._id }).lean()).toEqual([expect.objectContaining({ target: 'ops@duncit.com', status: 'PENDING', channel: 'EMAIL' })]);
    const silent = await createMeeting({ status: 'PROCESSING' });
    await makeNotes(silent);
    expect(await NotetakerDeliveryModel.countDocuments({ meeting_id: silent._id })).toBe(0);
  });

  it('completes with failed notes and the reason, and logs a crash without stopping', async () => {
    const silent = await createMeeting({ status: 'PROCESSING' });
    await makeNotes(silent, 'Ravi');
    expect(await reloadMeeting(silent._id)).toMatchObject({ status: 'COMPLETED', notes_status: 'FAILED', notes_error: expect.stringContaining('Nothing was said') });
    expect((await reloadMeeting(silent._id)).events.at(-1)).toMatchObject({ action: 'NOTES_FAILED', by: 'Ravi' });
    const t = await transcript({ text: 'hi', duration_ms: 1 });
    const crashing = await createMeeting({ status: 'PROCESSING', segments: [piece(0, { transcript_id: String(t._id) })] });
    prompt.mockRejectedValueOnce(new Error('prompt store down'));
    const error = jest.spyOn(logs.server, 'error');
    expect(await finishProcessing()).toBe(1);
    expect(error).toHaveBeenCalledWith('notetaker', 'notes', expect.objectContaining({ meeting_id: String(crashing._id) }));
  });

  it('deletes transcribed audio only, or all of it, and tolerates a file already gone', async () => {
    const files = ['a.wav', 'b.wav', 'c.wav'];
    files.forEach((f) => fs.writeFileSync(path.join(dir, f), 'x'));
    const m = await createMeeting({
      segments: [piece(0, { file_id: 'vps-private:a.wav' }), piece(1, { file_id: 'vps-private:b.wav', status: 'TRANSCRIBING' }), piece(2, { file_id: 'vps-private:gone.wav', status: 'FAILED' }), piece(3)],
    });
    expect(await deleteAudio(m, true)).toBe(2);
    expect(fs.existsSync(path.join(dir, 'a.wav'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'b.wav'))).toBe(true);
    const after = await reloadMeeting(m._id);
    expect(after.segments.map((s) => s.file_id)).toEqual(['', 'vps-private:b.wav', '', '']);
    expect(after.segments[0].audio_deleted_at).toBeInstanceOf(Date);
    expect(await deleteAudio(after, false)).toBe(1);
    expect(fs.existsSync(path.join(dir, 'b.wav'))).toBe(false);
    expect(await deleteAudio(await reloadMeeting(m._id), false)).toBe(0);
  });

  it('skips a file id that is not a private file, and surfaces a real delete error', async () => {
    const odd = await createMeeting({ segments: [piece(0, { file_id: 'https://cdn/x.wav' })] });
    expect(await deleteAudio(odd, false)).toBe(1);
    fs.mkdirSync(path.join(dir, 'folder.wav'));
    const blocked = await createMeeting({ segments: [piece(0, { file_id: 'vps-private:folder.wav' })] });
    await expect(deleteAudio(blocked, false)).rejects.toThrow();
    fs.rmdirSync(path.join(dir, 'folder.wav'));
  });

  it('purges a meeting with its transcripts', async () => {
    const t = await transcript({ text: 'x' });
    const m = await createMeeting({ segments: [piece(0, { transcript_id: String(t._id) }), piece(1, { transcript_id: '' })] });
    await purgeMeeting(m);
    expect(await NotetakerMeetingModel.countDocuments({ _id: m._id })).toBe(0);
    expect(await TranscriptModel.countDocuments({ _id: t._id })).toBe(0);
    const none = await createMeeting();
    await purgeMeeting(none);
    expect(await NotetakerMeetingModel.countDocuments({ _id: none._id })).toBe(0);
  });

  it('deletes audio and whole meetings once their retention has passed', async () => {
    fs.writeFileSync(path.join(dir, 'old.wav'), 'x');
    const finished = await createMeeting({ status: 'COMPLETED', segments: [piece(0, { file_id: 'vps-private:old.wav' })] });
    const live = await createMeeting({ status: 'RECORDING', segments: [piece(0, { file_id: 'vps-private:live.wav' })] });
    const now = Date.now() + 1000;
    expect(await applyRetention({ audio_retention_hours: 0, transcript_retention_days: 0 }, now)).toEqual({ audio: 1, meetings: 0 });
    expect((await reloadMeeting(finished._id)).segments[0].file_id).toBe('');
    expect((await reloadMeeting(live._id)).segments[0].file_id).toBe('vps-private:live.wav');
    await NotetakerMeetingModel.collection.updateOne({ _id: finished._id }, { $set: { created_at: new Date(Date.now() - 10 * 86_400_000) } });
    expect(await applyRetention({ audio_retention_hours: 24, transcript_retention_days: 7 })).toEqual({ audio: 0, meetings: 1 });
    expect(await NotetakerMeetingModel.countDocuments({ _id: finished._id })).toBe(0);
    expect(await NotetakerMeetingModel.countDocuments({ _id: live._id })).toBe(1);
  });
});

describe('scheduler', () => {
  it('ticks the engine, reads calendars every minute and watches the sign-in only while switched on', async () => {
    await runNotetakerTick();
    expect(syncAllCalendars).not.toHaveBeenCalled();
    expect(worker.login).not.toHaveBeenCalled();
    await NotetakerSettingsModel.create({ key: 'default', values: ON });
    // Three ticks of 20 seconds: one calendar read a minute.
    for (let i = 0; i < 6; i += 1) await runNotetakerTick();
    expect(syncAllCalendars).toHaveBeenCalledTimes(2);
    expect(worker.login).toHaveBeenCalledTimes(6);
  });

  it('does not run a timer under test', () => {
    const stop = startNotetakerScheduler();
    expect(typeof stop).toBe('function');
    stop();
  });
});

describe('health', () => {
  it('says what to add while the worker is not set up, and counts the queue and today', async () => {
    (isWorkerConfigured as jest.Mock).mockResolvedValue(false);
    await createMeeting({ status: 'QUEUED' });
    await createMeeting({ status: 'FAILED' });
    await OpenAiUsageLogModel.collection.insertMany([
      { task: 'notetaker.notes', cost_usd: 0.01234, created_at: new Date() },
      { task: 'notetaker.notes', cost_usd: 0.002, created_at: new Date() },
      { task: 'other', cost_usd: 5, created_at: new Date() },
    ]);
    const health = await notetakerHealth();
    expect(health).toMatchObject({
      worker_configured: false,
      worker_reachable: false,
      worker_error: expect.stringContaining('MEETING_WORKER_URL'),
      worker_active: 0,
      worker_max: 0,
      worker_cpu_percent: null,
      host_cpu_percent: 10,
      host_memory_percent: 40,
      host_disk_free_gb: 200,
      paused: true,
      pause_reason: 'The meeting worker is not reachable.',
      meetings_today: 2,
      failed_today: 1,
      ai_cost_today_usd: 0.0143,
    });
    expect(health.queue.find((q) => q.status === 'QUEUED')?.count).toBe(1);
    expect(health.queue.find((q) => q.status === 'RECORDING')?.count).toBe(0);
  });

  it('reads the worker load, or its error', async () => {
    (isWorkerConfigured as jest.Mock).mockResolvedValue(true);
    const ok = await notetakerHealth();
    expect(ok).toMatchObject({ login_state: 'SIGNED_IN', login_checked_at: '2026-12-25T06:00:00.000Z' });
    worker.login.mockRejectedValueOnce(new Error('404'));
    expect(await notetakerHealth()).toMatchObject({ login_state: 'UNKNOWN', login_checked_at: null });
    expect(ok).toMatchObject({ worker_configured: true, worker_reachable: true, worker_error: '', worker_max: 1, worker_memory_percent: 10, worker_disk_free_gb: 100, paused: false, ai_cost_today_usd: 0 });
    worker.load.mockRejectedValueOnce(new Error('timeout'));
    expect(await notetakerHealth()).toMatchObject({ worker_reachable: false, worker_error: 'timeout' });
    worker.load.mockRejectedValueOnce('refused');
    expect((await notetakerHealth()).worker_error).toBe('refused');
  });
});
