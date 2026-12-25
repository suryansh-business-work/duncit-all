/**
 * What the signed-in bot needs from the server, against a real database: the
 * owner hears why a meeting was not recorded, one mail says the Google sign-in
 * is gone, one call gets one bot however many meetings point at it, and the old
 * defaults move on once. The mail and the worker are stubbed at their edges.
 */
import { Types } from 'mongoose';

jest.mock('@services/email/email.service', () => ({ sendHtmlEmail: jest.fn() }));
jest.mock('../../notetaker.worker.client', () => ({
  ...jest.requireActual('../../notetaker.worker.client'),
  meetingWorker: { load: jest.fn(), login: jest.fn(), checkLogin: jest.fn(), start: jest.fn(), session: jest.fn(), leave: jest.fn(), segment: jest.fn(), dropSegment: jest.fn(), close: jest.fn() },
}));
jest.mock('@modules/platform/tech/tech.service', () => ({
  cpuUsagePercent: jest.fn(async () => 1),
  buildMemory: jest.fn(() => ({ usagePercent: 10 })),
  buildDisk: jest.fn(async () => ({ freeBytes: 100 * 1024 ** 3 })),
}));

import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import { sendHtmlEmail } from '@services/email/email.service';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import type { AuthUser } from '@context';
import { meetingWorker, WorkerRefusal, type WorkerSession } from '../../notetaker.worker.client';
import { alertFailure, checkLoginBeforeMeetings, watchLogin } from '../../notetaker.alerts';
import { attachDuplicates, meetCode, shareOutcome } from '../../notetaker.duplicates';
import { purgeMeeting } from '../../notetaker.finish';
import { migrateNotetakerDefaults } from '../../notetaker.migration';
import { NotetakerMeetingModel } from '../../notetaker.model';
import { expireQueued, follow, startNext } from '../../notetaker.runner';
import { notetakerService } from '../../notetaker.service';
import { NOTETAKER_DEFAULTS, NotetakerSettingsModel } from '../../notetakerSettings.model';
import { notetakerSettingsService } from '../../notetakerSettings.service';
import { createMeeting, OWNER, piece, reloadMeeting } from '../notetaker.fixtures';

const worker = meetingWorker as jest.Mocked<typeof meetingWorker>;
const mail = sendHtmlEmail as jest.Mock;
const ON = { ...NOTETAKER_DEFAULTS, enabled: true };
const me: AuthUser = { id: String(OWNER), roles: ['AI_MANAGER'], email: 'ravi@duncit.com' };
const NOTES = { summary: 'Agreed.', decisions: ['Ship'], action_items: [], blockers: [], requirements: [], objections: [], commitments: [], follow_ups: [], completed_work: [], outputs: [] };

const settle = () => new Promise((resolve) => setImmediate(resolve));
const actions = async (id: Types.ObjectId) => (await reloadMeeting(id)).events.map((e) => e.action);
const session = (over: Partial<WorkerSession> = {}): WorkerSession => ({
  id: 's',
  state: 'FAILED',
  reason_code: 'NOT_ALLOWED',
  reason: 'The meeting does not let this account in.',
  participants: null,
  started_at: null,
  admitted_at: null,
  ended_at: null,
  recorded_seconds: 0,
  segments: [],
  ...over,
});
const queued = (over: Record<string, unknown> = {}) => createMeeting({ status: 'QUEUED', scheduled_at: new Date(), ...over });

beforeEach(async () => {
  mail.mockResolvedValue({});
  worker.load.mockResolvedValue({ active: 0, max: 1, cpu_percent: 1, memory_percent: 1, disk_free_gb: 100 });
  worker.checkLogin.mockResolvedValue({ state: 'SIGNED_IN', checked_at: null });
  await UserModel.collection.insertOne({ _id: OWNER, email: 'ravi@duncit.com' });
});

describe('telling the owner a meeting was not recorded', () => {
  it('mails the reason and where to retry, once', async () => {
    const meeting = await createMeeting({ status: 'FAILED', title: 'Pitch <Acme>', failure_reason: 'The notetaker’s Google login has expired.' });
    await alertFailure(meeting._id);
    await alertFailure(meeting._id);
    expect(mail).toHaveBeenCalledTimes(1);
    const sent = mail.mock.calls[0][0];
    expect(sent).toMatchObject({ to: 'ravi@duncit.com', subject: 'The note taker could not record “Pitch <Acme>”', category: 'notification', source_detail: 'notetaker' });
    expect(sent.html).toContain('Pitch &lt;Acme&gt;');
    expect(sent.html).toContain('Why: The notetaker’s Google login has expired.');
    expect(sent.html).toContain('https://ai.duncit.com/notetaker');
    expect((await reloadMeeting(meeting._id)).failure_alerted_at).toBeInstanceOf(Date);
    expect(await actions(meeting._id)).toEqual(['ALERTED']);
  });

  it('logs an owner with no address, a mail that was not sent and a send that blew up, without throwing', async () => {
    const warn = jest.spyOn(logs.server, 'warn');
    const error = jest.spyOn(logs.server, 'error');
    const nobody = await createMeeting({ status: 'FAILED', owner_id: new Types.ObjectId() });
    await alertFailure(nobody._id);
    expect(mail).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('notetaker', 'alert-no-address', { meeting_id: String(nobody._id) });
    mail.mockResolvedValueOnce({ skipped: true, reason: 'Email is switched off.' });
    await alertFailure((await createMeeting({ status: 'FAILED' }))._id);
    expect(warn).toHaveBeenCalledWith('notetaker', 'alert-not-sent', { reason: 'Email is switched off.' });
    mail.mockRejectedValueOnce(new Error('smtp down'));
    await expect(alertFailure((await createMeeting({ status: 'FAILED' }))._id)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('notetaker', 'alert', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('mails when the bot cannot be started', async () => {
    const meeting = await queued();
    worker.start.mockRejectedValueOnce(new WorkerRefusal('BAD_REQUEST', 'That is not a Meet link.', 400));
    await startNext(ON);
    expect((await reloadMeeting(meeting._id)).status).toBe('FAILED');
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ html: expect.stringContaining('That is not a Meet link.') }));
  });

  it('mails when the join fails in the meeting', async () => {
    const meeting = await createMeeting({ status: 'JOINING', session_id: 's' });
    worker.session.mockResolvedValueOnce(session());
    await follow(meeting);
    expect((await reloadMeeting(meeting._id)).failure_code).toBe('NOT_ALLOWED');
    expect(mail).toHaveBeenCalledTimes(1);
  });

  it('mails when the worker restarted and lost the meeting, with or without audio', async () => {
    worker.session.mockRejectedValue(new WorkerRefusal('NOT_FOUND', 'No such session.', 404));
    const bare = await createMeeting({ status: 'JOINING', session_id: 'a' });
    const recorded = await createMeeting({ status: 'RECORDING', session_id: 'b', segments: [piece(0, { status: 'TRANSCRIBING' })] });
    await follow(bare);
    await follow(recorded);
    expect(mail).toHaveBeenCalledTimes(2);
    expect((await reloadMeeting(recorded._id)).status).toBe('PROCESSING');
  });

  it('mails when a meeting expires in the queue', async () => {
    await queued({ scheduled_at: new Date(Date.now() - 31 * 60_000) });
    expect(await expireQueued()).toBe(1);
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ html: expect.stringContaining('waited 30 minutes') }));
  });
});

describe('the Google sign-in', () => {
  const settingsRow = () => NotetakerSettingsModel.create({ key: 'default', values: ON });
  const login = (state: 'SIGNED_IN' | 'LOGIN_REQUIRED' | 'VERIFICATION_REQUIRED' | 'UNKNOWN') => worker.login.mockResolvedValue({ state, checked_at: null });

  it('is checked once for a meeting that starts within ten minutes', async () => {
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    await createMeeting({ status: 'SCHEDULED', scheduled_at: at(30) });
    await createMeeting({ status: 'SCHEDULED', scheduled_at: at(5), auto_join: false });
    await checkLoginBeforeMeetings();
    expect(worker.checkLogin).not.toHaveBeenCalled();
    const due = await createMeeting({ status: 'SCHEDULED', scheduled_at: at(9) });
    await checkLoginBeforeMeetings();
    await checkLoginBeforeMeetings();
    expect(worker.checkLogin).toHaveBeenCalledTimes(1);
    expect((await reloadMeeting(due._id)).login_checked_at).toBeInstanceOf(Date);
  });

  it('only logs a check the worker could not make', async () => {
    const warn = jest.spyOn(logs.server, 'warn');
    worker.checkLogin.mockRejectedValueOnce(new Error('timeout'));
    await createMeeting({ status: 'QUEUED', scheduled_at: new Date(Date.now() + 60_000) });
    await checkLoginBeforeMeetings();
    await settle();
    expect(warn).toHaveBeenCalledWith('notetaker', 'login-check', { error: expect.any(Error) });
  });

  it('mails every Super Admin once, and again only after it was signed in in between', async () => {
    await settingsRow();
    await UserModel.collection.insertMany([
      { email: 'boss@duncit.com', metadata: { role_keys: ['SUPER_ADMIN'] } },
      { metadata: { role_keys: ['SUPER_ADMIN'] } },
    ]);
    login('LOGIN_REQUIRED');
    await watchLogin({ alert_email: '' });
    await watchLogin({ alert_email: '' });
    expect(mail).toHaveBeenCalledTimes(1);
    expect(mail.mock.calls[0][0]).toMatchObject({ to: ['boss@duncit.com'], subject: 'The Duncit note taker needs to be signed in to Google again' });
    expect(mail.mock.calls[0][0].html).toContain('signed out');
    expect(mail.mock.calls[0][0].html).toContain('https://tech.duncit.com/notetaker');
    login('SIGNED_IN');
    await watchLogin({ alert_email: '' });
    login('VERIFICATION_REQUIRED');
    await watchLogin({ alert_email: 'ops@duncit.com' });
    expect(mail).toHaveBeenCalledTimes(2);
    expect(mail.mock.calls[1][0]).toMatchObject({ to: ['ops@duncit.com'] });
    expect(mail.mock.calls[1][0].html).toContain('never answers one');
  });

  it('says nothing while the worker cannot tell, or does not answer', async () => {
    await settingsRow();
    login('UNKNOWN');
    await watchLogin({ alert_email: 'ops@duncit.com' });
    worker.login.mockRejectedValueOnce(new Error('404'));
    await watchLogin({ alert_email: 'ops@duncit.com' });
    expect(mail).not.toHaveBeenCalled();
  });
});

describe('one call, one bot', () => {
  const url = 'https://meet.google.com/abc-defg-hij';

  it('reads the meeting code out of a link', () => {
    expect([meetCode(`${url}?authuser=0`), meetCode('https://example.com')]).toEqual(['abc-defg-hij', '']);
  });

  it('points the later meeting at the first and sends one bot', async () => {
    const first = await queued();
    const second = await queued({ source: 'CRM', meeting_url: `${url}?authuser=1` });
    const later = await queued({ scheduled_at: new Date(Date.now() + 60 * 60_000) });
    const other = await queued({ meeting_url: 'https://meet.google.com/xyz-abcd-efg' });
    expect(await attachDuplicates()).toBe(1);
    expect((await reloadMeeting(second._id)).shared_from).toEqual(first._id);
    expect(await actions(second._id)).toEqual(['SHARED']);
    for (const own of [first, later, other]) expect((await reloadMeeting(own._id)).shared_from).toBeNull();
    worker.start.mockResolvedValue(session({ state: 'JOINING' }));
    await startNext(ON);
    expect(worker.start).toHaveBeenCalledTimes(1);
    expect(worker.start.mock.calls[0][0].id).toBe(`${String(first._id)}-1`);
  });

  it('follows a recording that has ended only for a meeting that was due while the bot was there', async () => {
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    const primary = await createMeeting({ status: 'COMPLETED', scheduled_at: at(-10), ended_at: at(-4) });
    const during = await queued({ source: 'CRM', scheduled_at: at(-9) });
    const after = await queued({ source: 'CRM', scheduled_at: at(0) });
    expect(await attachDuplicates()).toBe(1);
    expect((await reloadMeeting(during._id)).shared_from).toEqual(primary._id);
    expect((await reloadMeeting(after._id)).shared_from).toBeNull();
  });

  it('gives the bot to the first of two meetings made in the same instant, with or without a set time', async () => {
    const made = new Date();
    const one = await queued({ _id: new Types.ObjectId('64b000000000000000000001'), scheduled_at: null });
    const two = await queued({ _id: new Types.ObjectId('64b000000000000000000002'), scheduled_at: null });
    await NotetakerMeetingModel.collection.updateMany({}, { $set: { created_at: made } });
    expect(await attachDuplicates()).toBe(1);
    expect((await reloadMeeting(two._id)).shared_from).toEqual(one._id);
    expect((await reloadMeeting(one._id)).shared_from).toBeNull();
  });

  it('counts nothing for a meeting that left the queue while it was being matched', async () => {
    await queued();
    await queued();
    const update = jest.spyOn(NotetakerMeetingModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    expect(await attachDuplicates()).toBe(0);
    update.mockRestore();
  });

  it('shows the followed meeting’s progress and notes to the other owner', async () => {
    const primary = await createMeeting({ status: 'RECORDING', scheduled_at: new Date(Date.now() - 40 * 60_000) });
    const follower = await queued({ source: 'CRM' });
    await attachDuplicates();
    expect(await reloadMeeting(follower._id)).toMatchObject({ status: 'RECORDING', shared_from: primary._id });
    expect(await actions(follower._id)).toEqual(['SHARED', 'ADMITTED']);
    await NotetakerMeetingModel.updateOne(
      { _id: primary._id },
      { $set: { status: 'COMPLETED', notes: NOTES, notes_status: 'READY', duration_seconds: 900, segments: [piece(0, { file_id: 'vps-private:a.wav', transcript_id: 'tx-1' })] } }
    );
    await shareOutcome(primary._id);
    const shared = await reloadMeeting(follower._id);
    expect(shared).toMatchObject({ status: 'COMPLETED', notes_status: 'READY', duration_seconds: 900, notes: expect.objectContaining({ summary: 'Agreed.' }) });
    // The audio stays with the meeting that recorded it.
    expect(shared.segments).toMatchObject([{ file_id: '', transcript_id: 'tx-1' }]);
    expect(await actions(follower._id)).toEqual(['SHARED', 'ADMITTED', 'NOTES_READY']);
    // Notes the other owner reviewed are theirs.
    await NotetakerMeetingModel.updateOne({ _id: follower._id }, { $set: { reviewed_at: new Date(), 'notes.summary': 'Mine.' } });
    await shareOutcome(primary._id);
    expect((await reloadMeeting(follower._id)).notes?.summary).toBe('Mine.');
  });

  it('tells the other owner too when the call could not be recorded', async () => {
    const primary = await queued();
    const follower = await queued();
    await attachDuplicates();
    await NotetakerMeetingModel.updateOne({ _id: primary._id }, { $set: { status: 'FAILED', failure_code: 'NOT_ALLOWED', failure_reason: 'Not let in.' } });
    await shareOutcome(primary._id);
    expect(await reloadMeeting(follower._id)).toMatchObject({ status: 'FAILED', failure_reason: 'Not let in.' });
    expect(mail).toHaveBeenCalledTimes(1);
  });

  it('gives a waiting follower its own bot when the followed meeting is cancelled or deleted', async () => {
    const primary = await queued({ scheduled_at: new Date(Date.now() - 1000) });
    const follower = await queued();
    await attachDuplicates();
    await notetakerService.cancel(me, String(primary._id));
    expect(await reloadMeeting(follower._id)).toMatchObject({ status: 'QUEUED', shared_from: null });
  });

  it('keeps what a follower already has when the followed meeting is gone', async () => {
    const gone = new Types.ObjectId();
    const live = await createMeeting({ status: 'RECORDING', shared_from: gone });
    const half = await createMeeting({ status: 'PROCESSING', shared_from: gone, segments: [piece(0), piece(1, { status: 'TRANSCRIBING' })] });
    const done = await createMeeting({ status: 'COMPLETED', shared_from: gone });
    await shareOutcome(gone);
    expect((await reloadMeeting(live._id)).status).toBe('QUEUED');
    expect((await reloadMeeting(half._id)).segments.map((s) => s.index)).toEqual([0]);
    expect(await reloadMeeting(done._id)).toMatchObject({ status: 'COMPLETED', shared_from: null });
  });

  it('lets a follower leave without stopping the other owner’s bot', async () => {
    const primary = await createMeeting({ status: 'RECORDING' });
    const follower = await createMeeting({ status: 'RECORDING', shared_from: primary._id });
    await notetakerService.stop(me, String(follower._id));
    expect(await reloadMeeting(follower._id)).toMatchObject({ status: 'CANCELLED', shared_from: null });
    expect((await reloadMeeting(primary._id)).stop_requested).toBe(false);
  });

  it('retries a failed follower on its own, ready to alert again', async () => {
    const meeting = await createMeeting({ status: 'FAILED', shared_from: new Types.ObjectId(), failure_alerted_at: new Date() });
    await NotetakerSettingsModel.create({ key: 'default', values: ON });
    await notetakerService.retry(me, String(meeting._id));
    expect(await reloadMeeting(meeting._id)).toMatchObject({ status: 'QUEUED', shared_from: null, failure_alerted_at: null });
  });

  it('keeps the transcripts another meeting still reads', async () => {
    const [a, b] = await TranscriptModel.create([{ text: 'a', job_id: new Types.ObjectId() }, { text: 'b', job_id: new Types.ObjectId() }], { validateBeforeSave: false }).then((docs) => docs.map((d) => String(d._id)));
    const primary = await createMeeting({ status: 'COMPLETED', segments: [piece(0, { transcript_id: a }), piece(1, { transcript_id: b })] });
    await createMeeting({ status: 'COMPLETED', shared_from: primary._id, segments: [piece(0, { transcript_id: a })] });
    await purgeMeeting(primary);
    expect((await TranscriptModel.find().lean()).map((t) => String(t._id))).toEqual([a]);
  });

  it('logs a sharing error and carries on', async () => {
    const error = jest.spyOn(logs.server, 'error');
    const find = jest.spyOn(NotetakerMeetingModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(shareOutcome(new Types.ObjectId())).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('notetaker', 'share', expect.objectContaining({ error: expect.any(Error) }));
    find.mockRestore();
  });
});

describe('moving the old defaults on', () => {
  const stored = async () => (await NotetakerSettingsModel.findOne({ key: 'default' }).lean())?.values;
  const old = (over: Record<string, unknown>) => {
    const { no_show_minutes: _noShow, ...before } = ON;
    return NotetakerSettingsModel.collection.insertOne({ key: 'default', values: { ...before, ...over } });
  };

  it('moves values still at their old default, once', async () => {
    await old({ audio_retention_hours: 0, alone_minutes: 5 });
    expect(await migrateNotetakerDefaults()).toEqual({ settings: 1 });
    expect(await stored()).toMatchObject({ audio_retention_hours: 720, alone_minutes: 3, no_show_minutes: 15 });
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { 'values.audio_retention_hours': 0 } });
    expect(await migrateNotetakerDefaults()).toEqual({ settings: 0 });
    expect((await stored())?.audio_retention_hours).toBe(0);
  });

  it('keeps what Tech chose', async () => {
    await old({ audio_retention_hours: 24, alone_minutes: 8 });
    await migrateNotetakerDefaults();
    expect(await stored()).toMatchObject({ audio_retention_hours: 24, alone_minutes: 8, no_show_minutes: 15 });
  });

  it('touches nothing where settings were never saved', async () => {
    expect(await migrateNotetakerDefaults()).toEqual({ settings: 0 });
  });
});

describe('saving settings', () => {
  const input = () => {
    const { no_show_minutes, admission_minutes, silence_minutes, silence_warning_minutes, silence_message, alert_email, ...older } = ON;
    return { ...older, audio_retention_hours: 2160 };
  };

  it('keeps the newer values when an older client saves without them', async () => {
    await notetakerSettingsService.update({ ...input(), no_show_minutes: 20, silence_minutes: 0, alert_email: 'ops@duncit.com' }, 'u1');
    const saved = await notetakerSettingsService.update(input(), 'u2');
    expect(saved).toMatchObject({ no_show_minutes: 20, silence_minutes: 0, alert_email: 'ops@duncit.com', admission_minutes: 15, audio_retention_hours: 2160 });
  });

  it('refuses times and addresses out of bounds', async () => {
    for (const bad of [{ audio_retention_hours: 2161 }, { no_show_minutes: 0 }, { admission_minutes: 31 }, { silence_minutes: 121 }, { silence_warning_minutes: 11 }, { alert_email: 'not-an-address' }]) {
      await expect(notetakerSettingsService.update({ ...input(), ...bad }, 'u1')).rejects.toThrow();
    }
  });
});
