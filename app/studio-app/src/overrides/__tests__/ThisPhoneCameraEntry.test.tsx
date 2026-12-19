import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraPurpose, VenueDeviceRole } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';
import { CreateVenueSmartPairingCodeDocument } from '@/venueSmart/devices/queries';
// The member specifier: inside a studio app it is this app's override.
import { ThisPhoneCameraEntry } from '@/venueSmart/cameras/ThisPhoneCameraEntry';

import { useDeviceSessionStore } from '../../venueSmart/device/deviceSession.store';
import {
  VenueDeviceAcceptPairingDocument,
  VenueDevicePairingPreviewDocument,
} from '../../venueSmart/device/queries';

const mockRequest = jest.fn();
const mockLoadCameras = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] = [];
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/venueSmart/cameras/useCameras', () => ({
  loadCameras: (...args: unknown[]) => mockLoadCameras(...args),
}));
jest.mock('../../venueSmart/device/deviceSession', () => ({
  loadDeviceSession: jest.fn(async () => null),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: jest.fn(async () => undefined),
}));

const flags = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const INITIAL = useDeviceSessionStore.getState();
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockFlags = flags(
    VENUE_SMART_FLAGS.PHONE_CAMERAS,
    VENUE_SMART_FLAGS.FOOTFALL,
    VENUE_SMART_FLAGS.TABLE_MONITORING,
  );
  mockLoadCameras.mockReset().mockResolvedValue([{ name: 'Tables camera' }]);
  mockRequest.mockReset().mockImplementation(async (document: unknown) => {
    if (document === CreateVenueSmartPairingCodeDocument)
      return { createVenuePairingCode: { code: '123456' } };
    if (document === VenueDevicePairingPreviewDocument)
      return { previewVenuePairing: { venue_id: 'v1', venue_name: 'Blue Cup Cafe' } };
    return {
      acceptVenuePairing: {
        device_session: 'sess-1',
        expires_at: '2027-06-01T00:00:00.000Z',
        device: { id: 'd1', name: 'Table camera 2', role: VenueDeviceRole.Camera },
      },
    };
  });
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('"This phone" as a camera in Venue Studio', () => {
  it('turns this phone into the camera in one tap, with no code to type into itself', async () => {
    renderWithProviders(<ThisPhoneCameraEntry venueId="v1" />);
    expect(screen.queryByTestId('venue-smart-camera-get-studio')).toBeNull();
    fireEvent.press(
      screen.getByTestId(`venue-smart-this-phone-purpose-${VenueCameraPurpose.Tables}`),
    );
    await press('venue-smart-camera-count-here');

    const [, made] = mockRequest.mock.calls.find(
      ([document]) => document === CreateVenueSmartPairingCodeDocument,
    ) as [unknown, { input: unknown }];
    // The venue has a "Tables camera" already: this one gets the next name.
    expect(made.input).toMatchObject({
      venue_id: 'v1',
      role: VenueDeviceRole.Camera,
      camera: { name: 'Tables camera 2', purpose: VenueCameraPurpose.Tables },
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VenueDeviceAcceptPairingDocument,
      expect.objectContaining({ code: '123456' }),
    );
    expect(useDeviceSessionStore.getState().session).toMatchObject({
      token: 'sess-1',
      role: 'CAMERA',
      venueId: 'v1',
      venueName: 'Blue Cup Cafe',
    });
  });

  it('says so and stays the owner’s phone when it could not be set up', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<ThisPhoneCameraEntry venueId="v1" />);
    await press('venue-smart-camera-count-here');
    expect(screen.getByTestId('venue-smart-camera-count-here-error')).toBeTruthy();
    expect(useDeviceSessionStore.getState().session).toBeNull();
  });

  it.each([
    ['phone cameras are off', flags(VENUE_SMART_FLAGS.FOOTFALL)],
    ['neither door nor table counting is on', flags(VENUE_SMART_FLAGS.PHONE_CAMERAS)],
  ])('shows nothing while %s', (_why, on) => {
    mockFlags = on;
    renderWithProviders(<ThisPhoneCameraEntry venueId="v1" />);
    expect(screen.queryByTestId('venue-smart-camera-count-here')).toBeNull();
  });
});
