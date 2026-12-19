import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { CameraDetailScreen } from '../CameraDetailScreen';
import {
  DeleteVenueSmartCameraDocument,
  SaveVenueSmartCameraDocument,
  VenueSmartCameraDocument,
} from '../queries';
import { answerFrom, DOOR_CAMERA, TABLE_CAMERA } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockForget = jest.fn();
let mockId = 'c1';

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/venueSmart/cameras/cameraSignIn', () => ({
  ...jest.requireActual('@/venueSmart/cameras/cameraSignIn'),
  forgetCameraSignIn: (...args: unknown[]) => mockForget(...args),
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
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: () => true,
  }),
  useRoute: () => ({ params: { id: mockId } }),
}));

const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
/** The settings, the rename and the delete wait behind one tap. */
const openMore = async () => fireEvent.press(await screen.findByTestId('venue-smart-camera-more'));

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockGoBack.mockReset();
  mockForget.mockReset().mockResolvedValue(undefined);
  mockId = 'c1';
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('A camera: rename and delete', () => {
  it('renames it, sending the rest unchanged', async () => {
    const save = jest.fn((vars: { input: { name: string } }) => ({
      saveVenueCameraSource: { ...TABLE_CAMERA, name: vars.input.name },
    }));
    mockId = 'c2';
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: TABLE_CAMERA }],
      [SaveVenueSmartCameraDocument, save],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    fireEvent.press(screen.getByTestId('venue-smart-camera-rename'));
    fireEvent.changeText(screen.getByTestId('field-name'), ' Hall ');
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-rename-save')));
    expect(save).toHaveBeenCalledWith({
      input: expect.objectContaining({ id: 'c2', name: 'Hall', network: TABLE_CAMERA.network }),
    });
    expect(screen.getByRole('heading', { name: 'Hall' })).toBeTruthy();
  });

  it('refuses an empty name, shows a refused rename, and cancels back to the old name', async () => {
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [
        SaveVenueSmartCameraDocument,
        new ApiError('Only the owner can do that', 200, { code: 'FORBIDDEN' }),
      ],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    fireEvent.press(screen.getByTestId('venue-smart-camera-rename'));
    fireEvent.changeText(screen.getByTestId('field-name'), ' ');
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-rename-save')));
    expect(screen.getByText('Give the camera a name')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-name'), 'Gate');
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-rename-save')));
    expect(screen.getByTestId('venue-smart-camera-rename-error')).toHaveTextContent(
      'Only the owner can do that',
    );
    fireEvent.press(screen.getByTestId('venue-smart-camera-rename-cancel'));
    fireEvent.press(screen.getByTestId('venue-smart-camera-rename'));
    expect(screen.getByTestId('field-name').props.value).toBe('Front door');
    expect(screen.queryByTestId('venue-smart-camera-rename-error')).toBeNull();
  });

  it('deletes it after a confirmation and leaves the page', async () => {
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [DeleteVenueSmartCameraDocument, { deleteVenueCameraSource: true }],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    fireEvent.press(screen.getByTestId('venue-smart-camera-delete'));
    expect(screen.getByText('Delete Front door?')).toBeTruthy();
    await act(async () =>
      fireEvent.press(screen.getByTestId('venue-smart-camera-delete-confirm-confirm')),
    );
    expect(calls(DeleteVenueSmartCameraDocument)[0]?.[1]).toEqual({ id: 'c1' });
    // The camera's sign-in leaves this phone with it, before its page closes.
    expect(mockForget).toHaveBeenCalledWith(DOOR_CAMERA);
    expect(mockForget.mock.invocationCallOrder[0]).toBeLessThan(
      mockGoBack.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('stays when the delete fails, saying why in the confirmation', async () => {
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [DeleteVenueSmartCameraDocument, new Error('Network request failed')],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    fireEvent.press(screen.getByTestId('venue-smart-camera-delete'));
    await act(async () =>
      fireEvent.press(screen.getByTestId('venue-smart-camera-delete-confirm-confirm')),
    );
    expect(screen.getByText('Network request failed')).toBeTruthy();
    expect(mockGoBack).not.toHaveBeenCalled();
    expect(mockForget).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('venue-smart-camera-delete-confirm-cancel'));
    expect(screen.queryByText('Delete Front door?')).toBeNull();
  });
});
