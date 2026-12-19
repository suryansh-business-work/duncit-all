import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ApiError } from '@/utils/errors';
import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import {
  CreateVenueSmartPairingCodeDocument,
  VenueSmartDevicesDocument,
} from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import { SaveVenueSmartCameraDocument, VenueSmartCamerasDocument } from '../queries';
import {
  answerFrom,
  CAMERA_PHONE,
  NO_CAMERAS,
  pairingCode,
  PROCESSOR,
} from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
let mockLanSupported = false;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: mockReplace,
    goBack: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@/venueSmart/cameras/useLanCameraDiscovery', () => ({
  useLanCameraDiscovery: () => ({
    ...jest.requireActual('@/venueSmart/cameras/useLanCameraDiscovery').useLanCameraDiscovery(),
    supported: mockLanSupported,
  }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE, PROCESSOR] } };
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map([
        [VenueSmartCamerasDocument, NO_CAMERAS],
        [CreateVenueSmartPairingCodeDocument, pairingCode()],
        ...answers,
      ]),
    ),
  );
const next = () => fireEvent.press(screen.getByTestId('venue-smart-camera-next'));

/** Steps one and two: the kind, then what it watches; a phone is then picked by hand, not by its QR. */
async function pickKindAndPurpose(kind: string, purpose: string) {
  fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${kind}`));
  next();
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${purpose}`));
  next();
  if (kind === VenueCameraKind.Phone) {
    fireEvent.press(screen.getByTestId('venue-smart-pair-camera-added'));
  }
  return screen.findByTestId('venue-smart-camera-device');
}

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockReplace.mockReset();
  mockLanSupported = false;
  mockFlags = on(
    VENUE_SMART_FLAGS.PHONE_CAMERAS,
    VENUE_SMART_FLAGS.DEVICES,
    VENUE_SMART_FLAGS.FOOTFALL,
  );
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Add a camera: step three', () => {
  it('adds a door phone camera filmed by the picked phone and opens it', async () => {
    const save = jest.fn(() => ({ saveVenueCameraSource: { id: 'c9' } }));
    serve([
      [VenueSmartDevicesDocument, DEVICES],
      [SaveVenueSmartCameraDocument, save],
    ]);
    renderWithProviders(<AddCameraScreen />);
    await pickKindAndPurpose(VenueCameraKind.Phone, VenueCameraPurpose.Entry);
    expect(screen.getByText('Which phone films?')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-camera-password-note')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-name'), 'Front door');
    fireEvent.changeText(screen.getByTestId('field-door'), 'Main');
    fireEvent.press(screen.getByTestId('venue-smart-camera-device-d3'));
    expect(
      within(screen.getByTestId('venue-smart-camera-next')).getByText('Add camera'),
    ).toBeTruthy();
    await act(async () => next());
    expect(save).toHaveBeenCalledWith({
      input: {
        venue_id: 'v1',
        name: 'Front door',
        area: 'Main',
        is_primary: true,
        kind: VenueCameraKind.Phone,
        purpose: VenueCameraPurpose.Entry,
        capture_device_id: 'd3',
      },
    });
    expect(mockReplace).toHaveBeenCalledWith('VenueSmartCamera', { id: 'c9' });
  });

  it('asks for a name and a device before saving', async () => {
    const save = jest.fn();
    serve([
      [VenueSmartDevicesDocument, DEVICES],
      [SaveVenueSmartCameraDocument, save],
    ]);
    renderWithProviders(<AddCameraScreen />);
    await pickKindAndPurpose(VenueCameraKind.Phone, VenueCameraPurpose.Entry);
    await act(async () => next());
    expect(screen.getByText('Give the camera a name')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-camera-device-error')).toHaveTextContent(
      'Choose a device',
    );
    expect(save).not.toHaveBeenCalled();
  });

  it('adds a recorder channel by its address only, saying the password stays on the device', async () => {
    mockFlags = on(
      VENUE_SMART_FLAGS.NETWORK_CAMERAS,
      VENUE_SMART_FLAGS.DEVICES,
      VENUE_SMART_FLAGS.TABLE_MONITORING,
    );
    const save = jest.fn(() => ({ saveVenueCameraSource: { id: 'c7' } }));
    serve([
      [VenueSmartDevicesDocument, DEVICES],
      [SaveVenueSmartCameraDocument, save],
    ]);
    renderWithProviders(<AddCameraScreen />);
    await pickKindAndPurpose(VenueCameraKind.NvrChannel, VenueCameraPurpose.Tables);
    expect(screen.getByText('Which device runs it?')).toBeTruthy();
    expect(screen.queryByTestId('field-door')).toBeNull();
    expect(screen.getByTestId('venue-smart-camera-password-note')).toHaveTextContent(
      /never reach Duncit/,
    );
    expect(
      within(screen.getByTestId('venue-smart-camera-search')).getByText(
        'Done on the phone that runs the camera',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('venue-smart-camera-check')).toBeTruthy();
    expect(screen.queryByTestId('field-password')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-name'), 'Hall');
    fireEvent.press(screen.getByTestId('venue-smart-camera-device-d4'));
    fireEvent.changeText(screen.getByTestId('field-host'), '203.0.113.5');
    fireEvent.changeText(screen.getByTestId('field-channel'), '3');
    await act(async () => next());
    expect(
      screen.getByText('Use the camera address on your venue network, e.g. 192.168.1.20'),
    ).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId('field-host'), '192.168.1.20');
    fireEvent.changeText(screen.getByTestId('field-path'), '/ch3');
    await act(async () => next());
    expect(save).toHaveBeenCalledWith({
      input: expect.objectContaining({
        kind: VenueCameraKind.NvrChannel,
        processor_device_id: 'd4',
        network: { host: '192.168.1.20', port: null, path: '/ch3', channel: 3 },
      }),
    });
  });

  it('shows the server sentence when the camera is refused', async () => {
    serve([
      [VenueSmartDevicesDocument, DEVICES],
      [
        SaveVenueSmartCameraDocument,
        new ApiError('That phone is not a camera phone', 200, { code: 'BAD_USER_INPUT' }),
      ],
    ]);
    renderWithProviders(<AddCameraScreen />);
    await pickKindAndPurpose(VenueCameraKind.Phone, VenueCameraPurpose.Entry);
    fireEvent.changeText(screen.getByTestId('field-name'), 'Front door');
    fireEvent.press(screen.getByTestId('venue-smart-camera-device-d3'));
    await act(async () => next());
    expect(screen.getByTestId('venue-smart-camera-save-error')).toHaveTextContent(
      'That phone is not a camera phone',
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('hides the on-device entries once this phone can search and check itself', async () => {
    mockLanSupported = true;
    mockFlags = on(
      VENUE_SMART_FLAGS.NETWORK_CAMERAS,
      VENUE_SMART_FLAGS.DEVICES,
      VENUE_SMART_FLAGS.FOOTFALL,
    );
    serve([[VenueSmartDevicesDocument, DEVICES]]);
    renderWithProviders(<AddCameraScreen />);
    await pickKindAndPurpose(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    expect(screen.queryByTestId('venue-smart-camera-search')).toBeNull();
    expect(screen.queryByTestId('venue-smart-camera-check')).toBeNull();
    expect(screen.queryByTestId('field-channel')).toBeNull();
  });
});
