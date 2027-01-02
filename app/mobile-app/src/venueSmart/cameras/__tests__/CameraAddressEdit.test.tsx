import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { CameraDetailScreen } from '../CameraDetailScreen';
import { SaveVenueSmartCameraDocument, VenueSmartCameraDocument } from '../queries';
import { answerFrom, DOOR_CAMERA, TABLE_CAMERA } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockRemember = jest.fn();
let mockId = 'c2';

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
// A phone that keeps sign-ins (Venue Studio), told here whether its store kept this one.
jest.mock('@/venueSmart/cameras/cameraSignIn', () => ({
  ...jest.requireActual('@/venueSmart/cameras/cameraSignIn'),
  rememberCameraSignIn: (...args: unknown[]) => mockRemember(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [{ key: 'venue_smart_phone_cameras', enabled: true }],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
  }),
  useRoute: () => ({ params: { id: mockId } }),
}));

let save: jest.Mock;
const serve = (camera: unknown, saved: unknown) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartCameraDocument, { venueCameraSource: camera }],
        [SaveVenueSmartCameraDocument, saved],
      ]),
    ),
  );
/** The settings, the rename and the delete wait behind one tap. */
const openMore = async () => fireEvent.press(await screen.findByTestId('venue-smart-camera-more'));
const openDialog = async () => {
  renderWithProviders(<CameraDetailScreen />);
  await openMore();
  fireEvent.press(screen.getByTestId('venue-smart-camera-address'));
};
const pressSave = () =>
  act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-address-save')));

beforeEach(() => {
  mockId = 'c2';
  save = jest.fn((vars: { input: { network: { host: string } } }) => ({
    saveVenueCameraSource: {
      ...TABLE_CAMERA,
      network: { ...TABLE_CAMERA.network, host: vars.input.network.host },
    },
  }));
  mockRequest.mockReset();
  mockRemember.mockReset().mockResolvedValue(true);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('A camera: change its address', () => {
  it('is offered for a network camera only, never for a phone camera', async () => {
    mockId = 'c1';
    serve(DOOR_CAMERA, save);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    expect(screen.getByTestId('venue-smart-camera-rename')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-camera-address')).toBeNull();
  });

  it('opens on the saved address and saves the new one, keeping the rest and the sign-in on the phone', async () => {
    serve(TABLE_CAMERA, save);
    await openDialog();
    // The row says it before the tap, and the dialog says it again.
    const dialog = within(screen.getByTestId('venue-smart-camera-address-dialog'));
    expect(dialog.getByText(/Its counting line, table zones and past counts stay/)).toBeTruthy();
    expect(screen.getByTestId('field-host').props.value).toBe('192.168.1.20');
    expect(screen.getByTestId('field-channel').props.value).toBe('3');
    fireEvent.changeText(screen.getByTestId('field-host'), ' 192.168.1.44 ');
    await pressSave();
    expect(mockRemember).toHaveBeenCalledWith(
      expect.objectContaining({ kind: TABLE_CAMERA.kind, host: '192.168.1.44' }),
    );
    const [variables] = save.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(variables.input).toMatchObject({
      id: 'c2',
      name: TABLE_CAMERA.name,
      processor_device_id: TABLE_CAMERA.processor_device_id,
      network: { host: '192.168.1.44', port: 554, path: '/ch1', channel: 3 },
    });
    expect(JSON.stringify(variables)).not.toMatch(/username|password/i);
    expect(screen.queryByTestId('venue-smart-camera-address-dialog')).toBeNull();
  });

  it('refuses an address outside the venue network and sends nothing', async () => {
    serve(TABLE_CAMERA, save);
    await openDialog();
    fireEvent.changeText(screen.getByTestId('field-host'), '8.8.8.8');
    await pressSave();
    expect(
      screen.getByText('Use the camera address on your venue network, e.g. 192.168.1.20'),
    ).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    expect(mockRemember).not.toHaveBeenCalled();
  });

  it('saves nothing when this phone could not keep the sign-in, and says so', async () => {
    mockRemember.mockResolvedValue(false);
    serve(TABLE_CAMERA, save);
    await openDialog();
    await pressSave();
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId('venue-smart-camera-address-error')).toHaveTextContent(
      'This phone could not keep the camera sign-in. Please try again.',
    );
  });

  it('shows a refused save, and cancelling goes back to the saved address', async () => {
    serve(TABLE_CAMERA, new ApiError('Only the owner can do that', 200, { code: 'FORBIDDEN' }));
    await openDialog();
    fireEvent.changeText(screen.getByTestId('field-host'), '192.168.1.44');
    await pressSave();
    expect(screen.getByTestId('venue-smart-camera-address-error')).toHaveTextContent(
      'Only the owner can do that',
    );
    fireEvent.press(screen.getByTestId('venue-smart-camera-address-cancel'));
    expect(screen.queryByTestId('venue-smart-camera-address-dialog')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-smart-camera-address'));
    expect(screen.getByTestId('field-host').props.value).toBe('192.168.1.20');
    expect(screen.queryByTestId('venue-smart-camera-address-error')).toBeNull();
  });
});
