import { logs } from '@observability/log';
import { callConnected, takeConsent } from '../../staffCallConsent';
import { attachRecordingRelay } from '../../staffCallRecording.socket';

type Handler = (payload?: unknown) => void;

const wire = (userId: string) => {
  const handlers = new Map<string, Handler>();
  const sent: { room: string; event: string; payload: unknown }[] = [];
  const socket = {
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    to: (room: string) => ({ emit: (event: string, payload: unknown) => sent.push({ room, event, payload }) }),
  };
  attachRecordingRelay(socket as never, userId, (id) => `staff:${id}`);
  return { sent, say: (event: string, payload?: unknown) => handlers.get(event)?.(payload) };
};

beforeEach(() => {
  jest.spyOn(logs.server, 'info').mockImplementation(() => undefined as never);
});
afterEach(() => jest.restoreAllMocks());

it('carries a question and its answer between two people on a call, and remembers the yes', () => {
  callConnected('p1', 'p2');
  const one = wire('p1');
  const two = wire('p2');
  one.say('call_record_ask', { to: 'p2', anything: 'else' });
  two.say('call_record_reply', { to: 'p1', allowed: true });
  expect(one.sent).toEqual([{ room: 'staff:p2', event: 'call_record_ask', payload: { from: 'p1' } }]);
  expect(two.sent).toEqual([{ room: 'staff:p1', event: 'call_record_reply', payload: { allowed: true, from: 'p2' } }]);
  expect(takeConsent('p1', 'p2')).toMatchObject({ requested_by: 'p1', granted_by: 'p2' });
});

it('takes only a real yes for a yes', () => {
  callConnected('q1', 'q2');
  wire('q1').say('call_record_ask', { to: 'q2' });
  const two = wire('q2');
  two.say('call_record_reply', { to: 'q1', allowed: 'true' });
  expect(two.sent[0].payload).toEqual({ allowed: false, from: 'q2' });
  expect(takeConsent('q1', 'q2')).toBeNull();
});

it('carries what is recorded and a request to stop', () => {
  callConnected('r1', 'r2');
  const one = wire('r1');
  one.say('call_record_state', { to: 'r2', recording: true });
  one.say('call_record_state', { to: 'r2' });
  one.say('call_record_stop', { to: 'r2' });
  expect(one.sent.map((row) => row.payload)).toEqual([{ recording: true, from: 'r1' }, { recording: false, from: 'r1' }, { from: 'r1' }]);
});

it.each(['call_record_ask', 'call_record_reply', 'call_record_state', 'call_record_stop'])('drops %s between people who are not on a call, or with nobody named', (event) => {
  const one = wire('s1');
  one.say(event, { to: 's2', allowed: true, recording: true });
  one.say(event, { to: 7 });
  one.say(event);
  expect(one.sent).toEqual([]);
});
