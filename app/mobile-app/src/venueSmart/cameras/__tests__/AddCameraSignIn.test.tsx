import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VenueSmartDevicesDocument } from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import { SaveVenueSmartCameraDocument } from '../queries';
import { answerFrom, CAMERA_PHONE, PROCESSOR } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockReplace = jest.fn();
const mockRemember = jest.fn();
const mockFlags = [
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
  VENUE_SMART_FLAGS.DEVICES,
  VENUE_SMART_FLAGS.FOOTFALL,
].map((key) => ({ key, enabled: true }));

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), replace: mockReplace, goBack: jest.fn() }),
}));
// A phone that keeps sign-ins (Venue Studio), told here whether its store kept this one.
jest.mock('@/venueSmart/cameras/cameraSignIn', () => ({
  ...jest.requireActual('@/venueSmart/cameras/cameraSignIn'),
  rememberCameraSignIn: (...args: unknown[]) => mockRemember(...args),
}));

const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE, PROCESSOR] } };
const next = () => fireEvent.press(screen.getByTestId('venue-smart-camera-next'));

async function fillNetworkCamera() {
  renderWithProviders(<AddCameraScreen />);
  fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Ip}`));
  next();
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
  next();
  await screen.findByTestId('venue-smart-camera-device');
  fireEvent.changeText(screen.getByTestId('field-name'), 'Gate');
  fireEvent.press(screen.getByTestId('venue-smart-camera-device-d4'));
  fireEvent.changeText(screen.getByTestId('field-host'), '192.168.1.20');
}

let save: jest.Mock;
beforeEach(() => {
  save = jest.fn(() => ({ saveVenueCameraSource: { id: 'c8' } }));
  mockRequest.mockReset().mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, DEVICES],
        [SaveVenueSmartCameraDocument, save],
      ]),
    ),
  );
  mockReplace.mockReset();
  mockRemember.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Add a camera: the sign-in on this phone', () => {
  it('keeps the sign-in on the phone first, then adds the camera by its address only', async () => {
    mockRemember.mockResolvedValue(true);
    await fillNetworkCamera();
    await act(async () => next());
    expect(mockRemember).toHaveBeenCalledWith(
      expect.objectContaining({ kind: VenueCameraKind.Ip, host: '192.168.1.20', username: '' }),
    );
    expect(mockRemember.mock.invocationCallOrder[0]).toBeLessThan(
      save.mock.invocationCallOrder[0] ?? 0,
    );
    const [variables] = save.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(variables.input).not.toHaveProperty('username');
    expect(variables.input).not.toHaveProperty('password');
    expect(mockReplace).toHaveBeenCalledWith('VenueSmartCamera', { id: 'c8' });
  });

  it('adds nothing when this phone could not keep the sign-in, and says so', async () => {
    mockRemember.mockResolvedValue(false);
    await fillNetworkCamera();
    await act(async () => next());
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId('venue-smart-camera-save-error')).toHaveTextContent(
      'This phone could not keep the camera sign-in. Please try again.',
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
