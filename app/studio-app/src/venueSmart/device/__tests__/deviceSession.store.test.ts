import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import type { DeviceSession } from '../deviceSession';
import {
  currentDeviceSession,
  useDeviceSessionStore,
  useVenueDevice,
} from '../deviceSession.store';

const mockLoad = jest.fn();
const mockSave = jest.fn();
const mockClear = jest.fn();
jest.mock('../deviceSession', () => ({
  loadDeviceSession: () => mockLoad(),
  saveDeviceSession: (session: unknown) => mockSave(session),
  clearDeviceSession: () => mockClear(),
}));

const SESSION: DeviceSession = {
  token: 'sess-1',
  expiresAt: '2027-06-01T00:00:00.000Z',
  deviceId: 'd1',
  deviceName: 'Counter tablet',
  role: 'REGISTER',
  venueId: 'v1',
  venueName: 'Blue Cup Cafe',
};

const INITIAL = useDeviceSessionStore.getState();
let warn: jest.SpyInstance;

beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockLoad.mockReset().mockResolvedValue(null);
  mockSave.mockReset().mockResolvedValue(undefined);
  mockClear.mockReset().mockResolvedValue(undefined);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

const state = () => useDeviceSessionStore.getState();

describe('hydrate', () => {
  it('reads the saved session once and is ready', async () => {
    mockLoad.mockResolvedValue(SESSION);
    await state().hydrate();
    expect(state()).toMatchObject({ session: SESSION, status: 'ready' });
    await state().hydrate();
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  it('is ready and unpaired when nothing was saved', async () => {
    await state().hydrate();
    expect(state()).toMatchObject({ session: null, status: 'ready' });
  });

  it('keeps a pairing that finished while the store was being read', async () => {
    let resolve: (value: DeviceSession | null) => void = () => undefined;
    mockLoad.mockReturnValue(new Promise((r) => (resolve = r)));
    const reading = state().hydrate();
    const fresh = { ...SESSION, token: 'fresh' };
    await state().start(fresh);
    resolve(SESSION);
    await reading;
    expect(state().session).toEqual(fresh);
  });

  it('starts unpaired and logs the reason when the secure store fails', async () => {
    mockLoad.mockRejectedValue(new Error('keystore locked'));
    await state().hydrate();
    expect(state()).toMatchObject({ session: null, status: 'ready' });
    expect(warn).toHaveBeenCalledWith('venue-device', 'hydrate', { message: 'keystore locked' });
  });

  it('logs an empty reason for a failure that is not an Error', async () => {
    mockLoad.mockRejectedValue('nope');
    await state().hydrate();
    expect(warn).toHaveBeenCalledWith('venue-device', 'hydrate', { message: '' });
  });
});

describe('start', () => {
  it('keeps and saves the new session, clearing an old notice and heartbeat', async () => {
    useDeviceSessionStore.setState({ ended: true, reachable: false, lastBeatAt: 'x' });
    await state().start(SESSION);
    expect(state()).toMatchObject({
      session: SESSION,
      status: 'ready',
      ended: false,
      reachable: null,
      lastBeatAt: null,
    });
    expect(mockSave).toHaveBeenCalledWith(SESSION);
    expect(currentDeviceSession()).toBe('sess-1');
  });

  it('keeps the session for now when saving fails, and logs without the session', async () => {
    mockSave.mockRejectedValue(new Error('disk full'));
    await state().start(SESSION);
    expect(state().session).toEqual(SESSION);
    expect(warn).toHaveBeenCalledWith('venue-device', 'save', { message: 'disk full' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('sess-1');
  });
});

describe('refresh', () => {
  beforeEach(async () => {
    await state().start(SESSION);
    mockSave.mockClear();
  });

  it('records the check-in and saves nothing when nothing changed', async () => {
    await state().refresh('sess-1', { deviceName: 'Counter tablet', role: 'REGISTER' }, 'T1');
    expect(state()).toMatchObject({ lastBeatAt: 'T1', reachable: true, session: SESSION });
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('follows a new job and a fresh session, and saves them', async () => {
    await state().refresh('sess-1', { role: 'KITCHEN', token: 'sess-2', expiresAt: 'E2' }, 'T2');
    const next = { ...SESSION, role: 'KITCHEN', token: 'sess-2', expiresAt: 'E2' };
    expect(state().session).toEqual(next);
    expect(mockSave).toHaveBeenCalledWith(next);
  });

  it('ignores an answer about a session that is gone', async () => {
    await state().refresh('old', { role: 'KITCHEN' }, 'T3');
    expect(state()).toMatchObject({ session: SESSION, lastBeatAt: null, reachable: null });
  });
});

describe('unreachable, forget and the ended notice', () => {
  it('marks a missed heartbeat without touching the session', async () => {
    await state().start(SESSION);
    state().unreachable();
    expect(state()).toMatchObject({ reachable: false, session: SESSION });
  });

  it('forgets the session on this phone and flags a server-ended one', async () => {
    await state().start(SESSION);
    await state().forget(true);
    expect(state()).toMatchObject({
      session: null,
      ended: true,
      reachable: null,
      lastBeatAt: null,
    });
    expect(mockClear).toHaveBeenCalled();
    expect(currentDeviceSession()).toBeNull();
    state().dismissEnded();
    expect(state().ended).toBe(false);
  });

  it('forgets quietly on a local unpair, logging a failed clear', async () => {
    mockClear.mockRejectedValue(new Error('gone'));
    await state().start(SESSION);
    await state().forget(false);
    expect(state()).toMatchObject({ session: null, ended: false });
    expect(warn).toHaveBeenCalledWith('venue-device', 'clear', { message: 'gone' });
  });
});

it('useVenueDevice follows the session', async () => {
  const { result } = renderHook(() => useVenueDevice());
  expect(result.current).toBeNull();
  await act(() => state().start(SESSION));
  expect(result.current).toEqual(SESSION);
});
