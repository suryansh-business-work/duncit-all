import {
  DEVICE_SESSION_KEY,
  clearDeviceSession,
  loadDeviceSession,
  saveDeviceSession,
  type DeviceSession,
} from '../deviceSession';

const mockStore = new Map<string, string>();
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  removeItem: jest.fn(async (key: string) => void mockStore.delete(key)),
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

beforeEach(() => mockStore.clear());

describe('device session storage', () => {
  it('reads nothing when this phone was never paired', async () => {
    await expect(loadDeviceSession()).resolves.toBeNull();
  });

  it('saves the session in the secure store and reads it back', async () => {
    await saveDeviceSession(SESSION);
    expect(JSON.parse(mockStore.get(DEVICE_SESSION_KEY) ?? '')).toEqual(SESSION);
    await expect(loadDeviceSession()).resolves.toEqual(SESSION);
  });

  it('removes damaged text and starts unpaired', async () => {
    mockStore.set(DEVICE_SESSION_KEY, '{not json');
    await expect(loadDeviceSession()).resolves.toBeNull();
    expect(mockStore.has(DEVICE_SESSION_KEY)).toBe(false);
  });

  it.each([
    ['an unknown job', { ...SESSION, role: 'CHEF' }],
    ['an empty session', { ...SESSION, token: '' }],
    ['a missing venue', { ...SESSION, venueId: undefined }],
  ])('removes a saved value with %s', async (_label, value) => {
    mockStore.set(DEVICE_SESSION_KEY, JSON.stringify(value));
    await expect(loadDeviceSession()).resolves.toBeNull();
    expect(mockStore.has(DEVICE_SESSION_KEY)).toBe(false);
  });

  it('clears the session on unpair', async () => {
    await saveDeviceSession(SESSION);
    await clearDeviceSession();
    expect(mockStore.has(DEVICE_SESSION_KEY)).toBe(false);
  });
});
