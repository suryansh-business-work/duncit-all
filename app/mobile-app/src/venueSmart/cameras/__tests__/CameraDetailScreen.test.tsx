import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { CameraDetailScreen } from '../CameraDetailScreen';
import {
  ReleaseVenueSmartCameraCounterDocument,
  SetVenueSmartCameraStatusDocument,
  VenueSmartCameraDocument,
} from '../queries';
import { answerFrom, DOOR_CAMERA, TABLE_CAMERA } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockId = 'c1';

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [{ key: 'venue_smart_phone_cameras', enabled: true }],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: () => true,
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ params: { id: mockId } }),
}));

const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockGoBack.mockReset();
  mockId = 'c1';
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('A camera: how it is doing', () => {
  it('shows a door camera’s state, when it was last heard from, and that no phone counts it', async () => {
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    renderWithProviders(<CameraDetailScreen />);
    expect(await screen.findByRole('heading', { name: 'Front door' })).toBeTruthy();
    const summary = screen.getByTestId('venue-smart-camera-summary');
    expect(within(summary).getByText('Door · Another phone')).toBeTruthy();
    expect(within(summary).getByText('Counting now.')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-camera-heartbeat')).toHaveTextContent(
      /^Last heard from /,
    );
    expect(screen.getByTestId('venue-smart-camera-counter')).toHaveTextContent(
      'No phone is counting this camera right now.',
    );
    expect(screen.queryByTestId('venue-smart-camera-release')).toBeNull();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartCameraDocument,
      { id: 'c1' },
      { auth: true },
    );
  });

  it('pauses counting, then resumes it', async () => {
    const setStatus = jest.fn((vars: { status: VenueCameraStatus }) => ({
      setVenueCameraStatus: { ...DOOR_CAMERA, status: vars.status },
    }));
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [SetVenueSmartCameraStatusDocument, setStatus],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    const target = await screen.findByTestId('venue-smart-camera-pause');
    await act(async () => fireEvent.press(target));
    expect(setStatus).toHaveBeenLastCalledWith({ id: 'c1', status: VenueCameraStatus.Paused });
    expect(
      within(screen.getByTestId('venue-smart-camera-status')).getByText('Paused'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-pause')).getByText('Resume counting'),
    ).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-pause')));
    expect(setStatus).toHaveBeenLastCalledWith({ id: 'c1', status: VenueCameraStatus.Online });
  });

  it('says plainly why a pause was refused', async () => {
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [
        SetVenueSmartCameraStatusDocument,
        new ApiError('Cameras are switched off', 200, { code: 'FEATURE_DISABLED' }),
      ],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    const target = await screen.findByTestId('venue-smart-camera-pause');
    await act(async () => fireEvent.press(target));
    expect(screen.getByTestId('venue-smart-camera-summary-error')).toHaveTextContent(
      'Cameras are switched off',
    );
  });

  it('frees a recorder channel from the phone counting it, and reloads', async () => {
    mockId = 'c2';
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: TABLE_CAMERA }],
      [ReleaseVenueSmartCameraCounterDocument, { releaseVenueCameraCounter: { id: 'c2' } }],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    expect(await screen.findByText('A phone is counting this camera now.')).toBeTruthy();
    expect(
      screen.getByText(
        'The camera is connected but no picture is coming through. Check the camera.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-camera-heartbeat')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-release')));
    expect(calls(ReleaseVenueSmartCameraCounterDocument)[0]?.[1]).toEqual({ id: 'c2' });
    expect(calls(VenueSmartCameraDocument)).toHaveLength(2);
  });

  it('keeps the counter when freeing it fails', async () => {
    mockId = 'c2';
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: TABLE_CAMERA }],
      [ReleaseVenueSmartCameraCounterDocument, new Error('Network request failed')],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    const target = await screen.findByTestId('venue-smart-camera-release');
    await act(async () => fireEvent.press(target));
    expect(screen.getByTestId('venue-smart-camera-summary-error')).toHaveTextContent(
      'Network request failed',
    );
    expect(calls(VenueSmartCameraDocument)).toHaveLength(1);
  });
});

describe('A camera: loading', () => {
  it('offers Retry when it could not load', async () => {
    serve([[VenueSmartCameraDocument, new Error('Network request failed')]]);
    renderWithProviders(<CameraDetailScreen />);
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    fireEvent.press(await screen.findByTestId('venue-smart-camera-retry'));
    expect(await screen.findByRole('heading', { name: 'Front door' })).toBeTruthy();
  });
});
