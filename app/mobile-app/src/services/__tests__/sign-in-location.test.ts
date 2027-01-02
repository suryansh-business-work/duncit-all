import { logs } from '@duncit/logs';
import { graphqlRequest } from '@/services/graphql.client';
import { endSession } from '@/services/session-guard';
import { hasNoSavedLocation, setLocationAfterSignIn } from '@/services/sign-in-location';
import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useMeStore } from '@/stores/me.store';
import { detectDeviceLocation } from '@/utils/device-location';

jest.mock('@/services/graphql.client');
jest.mock('@/utils/device-location');
jest.mock('@/services/push-registration', () => ({
  syncExpoPushToken: jest.fn().mockResolvedValue(undefined),
  removeExpoPushToken: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/services/auth-token');

const request = jest.mocked(graphqlRequest);
const detect = jest.mocked(detectDeviceLocation);
const lucknow = { id: 'lko', city: 'Lucknow', location_name: 'Lucknow' };
const mumbai = { id: 'bom', city: 'Mumbai', location_name: 'Mumbai' };
const found = { status: 'FOUND', city: 'Lucknow', location: lucknow, zone: 'Gomti Nagar' } as const;

const savedCity = (id: string | null) =>
  useMeStore.setState({ data: { me: { selected_location_id: id } } as never });
const city = () => useLocationStore.getState().selectedId;

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({} as never);
  useAuthStore.setState({ token: 'jwt' });
  useLocationStore.setState({ data: { locations: [lucknow, mumbai] } as never });
  useLocationStore.getState().clear();
  savedCity(null);
});

describe('setLocationAfterSignIn', () => {
  it('makes the place the device is in the city, and saves it to the account', async () => {
    detect.mockResolvedValue(found as never);
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(false);
    expect(useLocationStore.getState()).toMatchObject({
      selectedId: 'lko',
      zoneName: 'Gomti Nagar',
    });
    expect(request).toHaveBeenCalledWith(
      expect.anything(),
      { locationId: 'lko', zoneName: 'Gomti Nagar' },
      { auth: true },
    );
  });

  it('replaces the city saved on an earlier visit', async () => {
    savedCity('bom');
    useLocationStore.getState().hydrateFromUser('bom');
    detect.mockResolvedValue(found as never);
    await setLocationAfterSignIn('jwt');
    expect(city()).toBe('lko');
  });

  it('keeps the saved city when the permission is refused', async () => {
    savedCity('bom');
    detect.mockResolvedValue({ status: 'DENIED' });
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(false);
    expect(city()).toBe('bom');
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ['refused', { status: 'DENIED' }],
    ['somewhere Duncit is not', { status: 'UNSERVED', city: 'Leh' }],
  ])('asks for a pick when it is %s and no city was saved', async (_name, answer) => {
    detect.mockResolvedValue(answer as never);
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(true);
    expect(city()).toBe('');
  });

  it('asks for a pick, and logs, when the phone cannot find itself', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    detect.mockRejectedValue(new Error('location services are off'));
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith('auth', 'sign-in-location', { error: expect.any(Error) });
  });

  it('leaves a city picked by hand while the phone was still looking', async () => {
    detect.mockImplementation(async () => {
      useLocationStore.getState().select(mumbai as never);
      return found as never;
    });
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(false);
    expect(city()).toBe('bom');
  });

  it('does nothing for somebody who signed out meanwhile', async () => {
    detect.mockImplementation(async () => {
      useAuthStore.setState({ token: null });
      return found as never;
    });
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(false);
    expect(city()).toBe('');
  });

  it('does not ask for a permission it could not use, without the city list', async () => {
    useLocationStore.setState({ data: undefined });
    request.mockRejectedValue(new Error('offline'));
    await expect(setLocationAfterSignIn('jwt')).resolves.toBe(false);
    expect(detect).not.toHaveBeenCalled();
  });
});

it('leaves the place alone once they turn to choosing by hand', async () => {
  detect.mockResolvedValue(found as never);
  await expect(setLocationAfterSignIn('jwt', () => true)).resolves.toBe(false);
  expect(city()).toBe('');
  expect(request).not.toHaveBeenCalled();
});

describe('hasNoSavedLocation', () => {
  it('is true for an account without a saved city, false with one', async () => {
    await expect(hasNoSavedLocation()).resolves.toBe(true);
    savedCity('bom');
    await expect(hasNoSavedLocation()).resolves.toBe(false);
  });

  it('is false when the account cannot be read', async () => {
    useMeStore.setState({ data: undefined });
    request.mockRejectedValue(new Error('offline'));
    await expect(hasNoSavedLocation()).resolves.toBe(false);
  });
});

it('forgets the city with the session, so the next person does not start in it', async () => {
  useLocationStore.getState().select(mumbai as never, '', false);
  await endSession();
  expect(city()).toBe('');
});
