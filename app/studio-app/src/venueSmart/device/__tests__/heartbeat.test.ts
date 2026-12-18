import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';

import { SESSION } from '../__fixtures__/device';
import { useDeviceSessionStore } from '../deviceSession.store';
import { sendHeartbeat } from '../heartbeat';
import { VenueDeviceHeartbeatDocument } from '../queries';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('../deviceSession', () => ({
  loadDeviceSession: jest.fn(async () => null),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: jest.fn(async () => undefined),
}));

const INITIAL = useDeviceSessionStore.getState();
const state = () => useDeviceSessionStore.getState();
const beat = (device: object, extra: object = {}) => ({
  heartbeatVenueDevice: {
    server_time: '2026-12-17T10:00:00.000Z',
    device_session: null,
    expires_at: null,
    device: { id: 'd1', name: 'Counter tablet', role: 'REGISTER', ...device },
    ...extra,
  },
});
let warn: jest.SpyInstance;

beforeEach(async () => {
  useDeviceSessionStore.setState(INITIAL, true);
  await state().start(SESSION);
  mockRequest.mockReset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

it('sends nothing while this phone is not paired', async () => {
  await state().forget(false);
  await sendHeartbeat();
  expect(mockRequest).not.toHaveBeenCalled();
});

it('beats with this device session and records the check-in', async () => {
  mockRequest.mockResolvedValue(beat({}));
  await sendHeartbeat();
  expect(mockRequest).toHaveBeenCalledWith(VenueDeviceHeartbeatDocument, {
    deviceSession: 'sess-1',
  });
  expect(state()).toMatchObject({
    session: SESSION,
    reachable: true,
    lastBeatAt: '2026-12-17T10:00:00.000Z',
  });
});

it('follows the job and name the owner set', async () => {
  mockRequest.mockResolvedValue(beat({ role: 'KITCHEN', name: 'Kitchen screen' }));
  await sendHeartbeat();
  expect(state().session).toMatchObject({
    role: 'KITCHEN',
    deviceName: 'Kitchen screen',
    token: 'sess-1',
  });
});

it('keeps a fresh session handed out in the last month', async () => {
  mockRequest.mockResolvedValue(
    beat({}, { device_session: 'sess-2', expires_at: '2027-12-01T00:00:00.000Z' }),
  );
  await sendHeartbeat();
  expect(state().session).toMatchObject({ token: 'sess-2', expiresAt: '2027-12-01T00:00:00.000Z' });
});

it('keeps its job when the server names one this build does not know', async () => {
  mockRequest.mockResolvedValue(beat({ role: 'CHEF' }));
  await sendHeartbeat();
  expect(state().session?.role).toBe('REGISTER');
});

it('forgets a session the server ended and flags it for the start screen', async () => {
  mockRequest.mockRejectedValue(new ApiError('ended', 401, { code: 'VENUE_DEVICE_SESSION_ENDED' }));
  await sendHeartbeat();
  expect(state()).toMatchObject({ session: null, ended: true });
  expect(warn).not.toHaveBeenCalled();
});

it('keeps the session on a network failure, shows offline and logs the code only', async () => {
  mockRequest.mockRejectedValue(new ApiError('Network error.'));
  await sendHeartbeat();
  expect(state()).toMatchObject({ session: SESSION, reachable: false });
  expect(warn).toHaveBeenCalledWith('venue-device', 'heartbeat', { code: null });
  expect(JSON.stringify(warn.mock.calls)).not.toContain('sess-1');
});

it('drops the answer when the device was unpaired while the beat was out', async () => {
  mockRequest.mockImplementation(async () => {
    await state().forget(false);
    throw new ApiError('ended', 401, { code: 'VENUE_DEVICE_SESSION_ENDED' });
  });
  await sendHeartbeat();
  expect(state()).toMatchObject({ session: null, ended: false, reachable: null });
});
