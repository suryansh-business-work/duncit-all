type Handler = (payload?: unknown, ack?: (id: string | null) => void) => unknown;

const sent: { room: string; event: string; payload: Record<string, unknown> }[] = [];
let connect: (socket: unknown) => void = () => undefined;
const toRoom = (room: string) => ({ emit: (event: string, payload: Record<string, unknown>) => sent.push({ room, event, payload }) });

jest.mock('@realtime/io', () => ({
  getIo: () => ({
    on: (_event: string, handler: (socket: unknown) => void) => {
      connect = handler;
    },
    to: toRoom,
    in: () => ({ fetchSockets: async () => [] }),
  }),
}));

import { StaffCallModel } from '../../staffCall.model';
import { inCall } from '../../staffCallConsent';
import { attachStaffChatHandlers } from '../../staffChat.socket';

/** One person's browser. */
const browser = (userId: string) => {
  const handlers = new Map<string, Handler>();
  connect({ userId, id: `socket-${userId}`, join: () => undefined, emit: () => undefined, to: toRoom, on: (event: string, handler: Handler) => handlers.set(event, handler) });
  return { say: (event: string, payload?: unknown, ack?: (id: string | null) => void) => handlers.get(event)?.(payload, ack) };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const record = (from: ReturnType<typeof browser>, peerId: string, outcome: string) =>
  new Promise<string | null>((resolve) => {
    from.say('call_record', { peerId, kind: 'AUDIO', outcome, durationSeconds: 5, startedAt: new Date().toISOString() }, resolve);
  });

beforeAll(() => attachStaffChatHandlers());
beforeEach(() => {
  sent.length = 0;
});

it('writes the agreement on the call it was given on, and tells the other end which row that is', async () => {
  const caller = browser('w1');
  const callee = browser('w2');
  await callee.say('call_answer', { to: 'w1', sdp: {} });
  caller.say('call_record_ask', { to: 'w2' });
  callee.say('call_record_reply', { to: 'w1', allowed: true });
  await callee.say('call_end', { to: 'w1' });
  const callId = await record(callee, 'w1', 'ANSWERED');
  await settle();

  expect((await StaffCallModel.findById(callId).lean())?.recording_consent).toMatchObject({ requested_by: 'w1', granted_by: 'w2' });
  expect(sent.find((row) => row.event === 'call_saved')).toEqual({ room: 'staff:w1', event: 'call_saved', payload: { from: 'w2', call_id: callId, outcome: 'ANSWERED' } });
});

it('writes none on a call nobody agreed to record, nor on one that was never answered', async () => {
  const caller = browser('x1');
  const callee = browser('x2');
  await callee.say('call_answer', { to: 'x1', sdp: {} });
  caller.say('call_record_ask', { to: 'x2' });
  callee.say('call_record_reply', { to: 'x1', allowed: false });
  const refused = await record(caller, 'x2', 'ANSWERED');
  expect((await StaffCallModel.findById(refused).lean())?.recording_consent).toBeNull();

  callee.say('call_record_reply', { to: 'x1', allowed: true });
  caller.say('call_record_ask', { to: 'x2' });
  callee.say('call_record_reply', { to: 'x1', allowed: true });
  const cancelled = await record(caller, 'x2', 'CANCELLED');
  expect((await StaffCallModel.findById(cancelled).lean())?.recording_consent).toBeNull();
});

it('is no longer a call once somebody hangs up or declines, and is one again for browsers that come back', async () => {
  const one = browser('y1');
  const two = browser('y2');
  await two.say('call_answer', { to: 'y1', sdp: {} });
  expect(inCall('y1', 'y2')).toBe(true);
  await one.say('call_end', { to: 'y2' });
  expect(inCall('y1', 'y2')).toBe(false);
  one.say('call_resume', { to: 'y2' });
  two.say('call_resume', { to: 'y1' });
  expect(inCall('y1', 'y2')).toBe(true);
});

it('is over when a browser goes and does not come back', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  try {
    const one = browser('z1');
    const two = browser('z2');
    await two.say('call_answer', { to: 'z1', sdp: {} });
    one.say('disconnect');
    expect(inCall('z1', 'z2')).toBe(true);
    jest.advanceTimersByTime(6000);
    expect(inCall('z1', 'z2')).toBe(false);
    expect(sent.some((row) => row.event === 'call_end' && row.room === 'staff:z2')).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
