import { logs } from '@observability/log';
import { resolveAuthUser } from '@context';
import { SimulatorAccessGrantModel } from '../../access/simulatorAccess.model';
import { applyLiveInput, liveActor, watchable, type LiveClient } from '../../sessions/simulatorLive.access';
import { emitSessionEvents } from '../../sessions/simulatorLive';
import { failStuckLaunches, pumpSession, pumpSessions } from '../../sessions/simulatorPump';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { WorkerRefusal, workerJson } from '../../worker/simulatorWorker.client';
import type { WorkerEvent } from '../../worker/simulatorWorker.types';
import { actor, calls, events, info, newId, session, workerAnswers } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
}));
jest.mock('../../sessions/simulatorLive', () => ({ ...jest.requireActual('../../sessions/simulatorLive'), emitSessionEvents: jest.fn() }));
jest.mock('@context', () => ({ ...jest.requireActual('@context'), resolveAuthUser: jest.fn() }));

const worker = workerJson as jest.Mock;
const emit = emitSessionEvents as jest.Mock;
const signedIn = resolveAuthUser as jest.Mock;
const person = actor();

const happened = (over: Partial<WorkerEvent> = {}): WorkerEvent => ({ seq: 1, at: '2026-12-01T10:00:00.000Z', category: 'INTERACTION', type: 'CLICK', actor: 'HUMAN', data: {}, ...over });

let warn: jest.SpyInstance;

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  signedIn.mockReset();
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

describe('pumpSession', () => {
  it('keeps every new line with the session it belongs to', async () => {
    const doc = await session(person, { last_event_seq: 4, account_id: newId(), recording_id: newId() });
    const lines = [
      happened({ seq: 5, data: { ok: true, duration_ms: 40, code: '', name: 'Join' } }),
      happened({ seq: 6, category: 'AUTOMATION', type: 'STEP', actor: 'AI', data: { ok: false, code: 'NOT_VISIBLE', duration_ms: 'slow' } }),
      happened({ seq: 7, category: 'SECURITY', type: 'BLOCKED_HOST', actor: 'SYSTEM', data: { host: 'evil.com', ok: true } }),
      happened({ seq: 8, category: 'RECORDING', type: 'FAILED', actor: 'SYSTEM', data: {} }),
      happened({ seq: 9, category: 'CONSOLE', type: 'LOG', data: { code: 7 } }),
    ];
    workerAnswers(worker, { 'GET /sessions/:id/events': { events: lines, last: 9 }, 'GET /sessions/:id': info() });
    expect(await pumpSession(doc)).toBe(5);
    expect(calls(worker, 'GET', /events/)[0].path).toBe(`/sessions/${doc._id}/events?after=4`);
    const kept = await events({ session_id: String(doc._id) });
    const of = (type: string) => kept.find((line) => line.type === type);
    expect(of('CLICK')).toMatchObject({ category: 'INTERACTION', result: 'OK', actor_id: person.id, actor_kind: 'HUMAN', duration_ms: 40, error_code: '', data: { name: 'Join', ok: true }, recording_id: doc.recording_id, account_id: doc.account_id, operation: 'INTERACTION', chain_seq: null });
    expect(of('STEP')).toMatchObject({ result: 'FAILED', actor_kind: 'AI', error_code: 'NOT_VISIBLE', duration_ms: 0 });
    // A block the browser made by itself is activity beside the session, not a link of the audited chain.
    expect(of('BLOCKED_HOST')).toMatchObject({ category: 'SESSION', result: 'DENIED', actor_id: '', actor_kind: 'SYSTEM', operation: 'SECURITY', chain_seq: null });
    expect(of('FAILED')).toMatchObject({ category: 'RECORDING', result: 'FAILED' });
    expect(of('LOG')).toMatchObject({ result: 'INFO', error_code: '' });
    expect(emit).toHaveBeenCalledWith(String(doc._id), lines, info());
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ last_event_seq: 9, url: info().url, title: 'Home', last_activity_at: new Date(info().last_activity_at) });
  });

  it('keeps its place when nothing is new, and goes back when the worker started counting again', async () => {
    const doc = await session(person, { last_event_seq: 12 });
    workerAnswers(worker, { 'GET /sessions/:id/events': { events: [], last: 12 }, 'GET /sessions/:id': info() });
    expect(await pumpSession(doc)).toBe(0);
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ last_event_seq: 12 });
    workerAnswers(worker, { 'GET /sessions/:id/events': { events: [], last: 3 }, 'GET /sessions/:id': info() });
    await pumpSession(doc);
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ last_event_seq: 3 });
  });

  it('closes a session whose browser is gone', async () => {
    const doc = await session(person);
    workerAnswers(worker, { 'GET /sessions/:id/events': new WorkerRefusal('NOT_FOUND', 'gone', 404) });
    expect(await pumpSession(doc)).toBe(0);
    const kept = await SimulatorSessionModel.findById(doc._id).lean();
    expect(kept).toMatchObject({ status: 'CLOSED', close_reason: 'BROWSER_GONE' });
    expect(kept?.ended_at).toBeInstanceOf(Date);
  });

  it('leaves the reason of a session that was closed while it was being asked about', async () => {
    const doc = await session(person);
    workerAnswers(worker, {
      'GET /sessions/:id/events': async () => {
        await SimulatorSessionModel.updateOne({ _id: doc._id }, { status: 'CLOSED', close_reason: 'REQUESTED' });
        throw new WorkerRefusal('SESSION_CLOSED', 'closed', 410);
      },
    });
    await pumpSession(doc);
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ close_reason: 'REQUESTED' });
  });

  it('keeps a session open when the worker only did not answer', async () => {
    const doc = await session(person);
    workerAnswers(worker, { 'GET /sessions/:id/events': new Error('timeout') });
    expect(await pumpSession(doc)).toBe(0);
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ status: 'ACTIVE' });
    expect(warn).toHaveBeenCalledWith('simulator', 'pump', expect.objectContaining({ session: String(doc._id) }));
  });
});

describe('pumpSessions', () => {
  it('reads the sessions that have a browser, and adds up what was new', async () => {
    await session(person);
    await session(person, { status: 'AUTHENTICATION_REQUIRED' });
    await session(person, { status: 'STARTING' });
    await session(person, { status: 'CLOSED' });
    workerAnswers(worker, { 'GET /sessions/:id/events': { events: [happened()], last: 1 }, 'GET /sessions/:id': info() });
    expect(await pumpSessions()).toBe(2);
    expect(calls(worker, 'GET', /events/)).toHaveLength(2);
  });
});

describe('failStuckLaunches', () => {
  it('fails a launch that never finished, and no other', async () => {
    const now = Date.now();
    const stuck = await session(person, { status: 'STARTING' });
    const open = await session(person);
    expect(await failStuckLaunches()).toBe(0);
    expect(await failStuckLaunches(now + 60_000)).toBe(0);
    expect(await failStuckLaunches(now + 4 * 60_000)).toBe(1);
    expect(await SimulatorSessionModel.findById(stuck._id).lean()).toMatchObject({ status: 'FAILED', error_code: 'LAUNCH_INTERRUPTED' });
    expect(await SimulatorSessionModel.findById(open._id).lean()).toMatchObject({ status: 'ACTIVE' });
  });
});

describe('who is on a live socket', () => {
  const client = (over: Partial<LiveClient> = {}): LiveClient => ({ token: 'jwt', actor: null, checkedAt: 0, ...over });
  const user = { id: person.id, email: 'p@duncit.com', roles: ['SUPPORT_USER'] };

  it('is the account, read again every half minute, so a seat taken away stops', async () => {
    const socket = client();
    signedIn.mockResolvedValue(user);
    const start = 1_000_000;
    expect(await liveActor(socket, start)).toMatchObject({ id: person.id, kind: 'HUMAN' });
    signedIn.mockResolvedValue({ ...user, roles: [] });
    expect((await liveActor(socket, start + 29_999))?.permissions.has('simulator.interact')).toBe(true);
    expect((await liveActor(socket, start + 30_000))?.permissions.has('simulator.interact')).toBe(false);
    signedIn.mockResolvedValue(null);
    expect(await liveActor(socket, start + 60_000)).toBeNull();
    expect(signedIn).toHaveBeenCalledTimes(3);
    expect(signedIn).toHaveBeenCalledWith('Bearer jwt');
  });

  it('is nobody without a token', async () => {
    expect(await liveActor(client({ token: '' }))).toBeNull();
    expect(signedIn).not.toHaveBeenCalled();
  });

  it('watches their own open session, and nothing else', async () => {
    signedIn.mockResolvedValue(user);
    const mine = String((await session(person))._id);
    const theirs = String((await session(actor()))._id);
    expect(await watchable(client(), { session_id: mine })).toBe(mine);
    expect(await watchable(client(), { session_id: theirs })).toBeNull();
    expect(await watchable(client(), { session_id: newId() })).toBeNull();
    for (const raw of [null, {}, { session_id: 'x' }, { session_id: { $ne: '' } }]) expect(await watchable(client(), raw)).toBeNull();
    await SimulatorSessionModel.updateOne({ _id: mine }, { status: 'CLOSED' });
    await expect(watchable(client(), { session_id: mine })).rejects.toThrow('has ended');
  });

  it('is refused without the permission, and allowed everybody’s when they run the simulator', async () => {
    const theirs = String((await session(actor()))._id);
    signedIn.mockResolvedValue({ ...user, roles: ['USER'] });
    expect(await watchable(client(), { session_id: theirs })).toBeNull();
    signedIn.mockResolvedValue(null);
    expect(await watchable(client(), { session_id: theirs })).toBeNull();
    signedIn.mockResolvedValue({ ...user, roles: ['SUPER_ADMIN'] });
    expect(await watchable(client(), { session_id: theirs })).toBe(theirs);
  });

  it('puts a person’s own hand on their own session under their control', async () => {
    signedIn.mockResolvedValue(user);
    workerAnswers(worker, { 'POST /sessions/:id/input': {} });
    const id = String((await session(person))._id);
    const input = { session_id: id, events: [{ type: 'down', x: 1, y: 2 }] };
    expect(await applyLiveInput(client(), input)).toBe('OK');
    expect(calls(worker, 'POST', /input$/)[0].body).toEqual({ events: input.events });
  });

  it('answers with why a hand was not put on the session', async () => {
    const mine = String((await session(person))._id);
    const given = String((await session(person, { control: 'AI', mode: 'HYBRID' }))._id);
    const ended = String((await session(person, { status: 'CLOSED' }))._id);
    const theirs = String((await session(actor()))._id);
    const hand = (session_id: string) => applyLiveInput(client(), { session_id, events: [{}] });
    signedIn.mockResolvedValue(user);
    expect(await applyLiveInput(client(), { session_id: mine, events: [] })).toBe('INVALID');
    expect(await applyLiveInput(client(), { session_id: mine, events: Array.from({ length: 61 }, () => ({})) })).toBe('INVALID');
    expect(await hand(given)).toBe('AI_CONTROL');
    expect(await hand(ended)).toBe('NOT_FOUND');
    expect(await hand(theirs)).toBe('NOT_FOUND');
    signedIn.mockResolvedValue({ ...user, roles: ['SUPER_ADMIN'] });
    expect(await hand(theirs)).toBe('NOT_FOUND');
    signedIn.mockResolvedValue({ ...user, roles: ['SIMULATOR_USER'] });
    expect(await hand(mine)).toBe('FORBIDDEN');
    signedIn.mockResolvedValue(null);
    expect(await hand(mine)).toBe('FORBIDDEN');
    expect(worker).not.toHaveBeenCalled();
  });

  it('follows a grant that was changed while the socket was open', async () => {
    signedIn.mockResolvedValue({ ...user, roles: ['SIMULATOR_USER'] });
    workerAnswers(worker, { 'POST /sessions/:id/input': {} });
    const socket = client();
    const input = { session_id: String((await session(person))._id), events: [{}] };
    expect(await applyLiveInput(socket, input)).toBe('FORBIDDEN');
    await SimulatorAccessGrantModel.create({ subject_type: 'USER', subject: person.id, permissions: ['simulator.interact'] });
    socket.checkedAt = 0;
    expect(await applyLiveInput(socket, input)).toBe('OK');
  });
});
