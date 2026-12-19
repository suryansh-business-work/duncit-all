import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueLiveMode } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom, DOOR_CAMERA, featureOff } from '../../cameras/__fixtures__/cameras';
import { CamerasScreen } from '../../cameras/CamerasScreen';
import { VenueSmartCamerasDocument } from '../../cameras/queries';
import { appInFront, openSocket } from '../__fixtures__/liveSocket';
import { LiveModeCard } from '../LiveModeCard';
import { SetVenueSmartLiveModeDocument, VenueSmartLiveSettingsDocument } from '../queries';

const mockRequest = jest.fn();

jest.mock('socket.io-client', () => jest.requireActual('../__fixtures__/liveSocket'));
jest.mock('@/services/auth-token', () => ({ getAuthToken: async () => 'owner-token' }));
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
  useIsFocused: () => true,
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
    addListener: () => () => undefined,
  }),
}));

const settings = (mode: VenueLiveMode) => ({ venueLiveSettings: { venue_id: 'v1', mode } });
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const toggle = () => screen.getByTestId('venue-smart-live-mode-toggle');
const choose = (mode: VenueLiveMode) =>
  act(async () => fireEvent.press(screen.getByTestId(`venue-smart-live-mode-${mode}`)));

beforeEach(() => {
  appInFront();
  mockRequest.mockReset();
  jest.spyOn(logs.mobileApp, 'info').mockImplementation(() => undefined);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('How the live view travels', () => {
  it('opens to the three ways, saves the picked one and starts the live view again', async () => {
    const save = jest.fn((vars: { mode: VenueLiveMode }) => ({
      setVenueLiveMode: { venue_id: 'v1', mode: vars.mode },
    }));
    serve([
      [VenueSmartCamerasDocument, { venueCameraSources: { sources: [DOOR_CAMERA] } }],
      [VenueSmartLiveSettingsDocument, settings(VenueLiveMode.Auto)],
      [SetVenueSmartLiveModeDocument, save],
    ]);
    renderWithProviders(<CamerasScreen />);
    expect(await screen.findByTestId('venue-smart-live-mode-now')).toHaveTextContent('Automatic');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartLiveSettingsDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    const before = await openSocket();
    expect(toggle().props['aria-expanded']).toBe(false);
    expect(screen.queryByTestId('venue-smart-live-mode')).toBeNull();
    fireEvent.press(toggle());
    expect(toggle().props['aria-expanded']).toBe(true);
    expect(screen.getByTestId('venue-smart-live-mode-AUTO').props['aria-checked']).toBe(true);
    expect(screen.getByLabelText('Off. Nobody can watch live. Counting goes on.')).toBeTruthy();
    await choose(VenueLiveMode.LocalOnly);
    expect(save).toHaveBeenCalledWith({ venue_id: 'v1', mode: VenueLiveMode.LocalOnly });
    expect(screen.getByLabelText('Live view connection. Only our Wi-Fi')).toBeTruthy();
    expect(toggle().props['aria-expanded']).toBe(false);
    expect(before.closed).toBe(true);
    expect(await openSocket()).not.toBe(before);
  });

  it('says why a change did not save, stays open and keeps the old way', async () => {
    const onChanged = jest.fn();
    serve([
      [VenueSmartLiveSettingsDocument, settings(VenueLiveMode.Off)],
      [
        SetVenueSmartLiveModeDocument,
        new ApiError('Only the owner can do that', 200, { code: 'FORBIDDEN' }),
      ],
    ]);
    renderWithProviders(<LiveModeCard venueId="v1" onChanged={onChanged} />);
    expect(await screen.findByTestId('venue-smart-live-mode-now')).toHaveTextContent('Off');
    fireEvent.press(toggle());
    await choose(VenueLiveMode.Auto);
    expect(screen.getByTestId('venue-smart-live-mode-error')).toHaveTextContent(
      'Only the owner can do that',
    );
    expect(toggle().props['aria-expanded']).toBe(true);
    expect(screen.getByTestId('venue-smart-live-mode-OFF').props['aria-checked']).toBe(true);
    expect(onChanged).not.toHaveBeenCalled();
    fireEvent.press(toggle());
    expect(screen.queryByTestId('venue-smart-live-mode')).toBeNull();
  });

  it('is not shown where the live view is switched off for the venue’s plan', async () => {
    serve([[VenueSmartLiveSettingsDocument, featureOff()]]);
    renderWithProviders(<LiveModeCard venueId="v1" onChanged={jest.fn()} />);
    await act(async () => undefined);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('venue-smart-live-mode-toggle')).toBeNull();
  });
});
