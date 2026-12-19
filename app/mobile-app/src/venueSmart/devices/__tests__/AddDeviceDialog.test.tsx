import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueDeviceRole } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { DevicesScreen } from '../DevicesScreen';
import { CreateVenueSmartPairingCodeDocument, VenueSmartDevicesDocument } from '../queries';
import { answerFrom, pairingCode } from '../../cameras/__fixtures__/cameras';
import { EMPTY } from '../__fixtures__/devices';

const mockRequest = jest.fn();
let mockWarn: jest.SpyInstance;
let mockFlags: { key: string; enabled: boolean }[] | undefined;
let mockVenues = { venueId: 'v1' as string | null, isLoading: false, error: null as string | null };
const mockUseMyVenues = jest.fn(() => mockVenues);

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockUseMyVenues() }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

const serve = (answers: Map<unknown, unknown>) =>
  mockRequest.mockImplementation(answerFrom(answers));

beforeEach(() => {
  mockRequest.mockReset();
  mockWarn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockWarn.mockClear();
  mockFlags = [{ key: VENUE_SMART_FLAGS.DEVICES, enabled: true }];
  mockVenues = { venueId: 'v1', isLoading: false, error: null };
  mockUseMyVenues.mockClear();
});

describe('Add a device', () => {
  const made = pairingCode();

  it('asks what it will do, names it after the job, and shows a QR, its code and its countdown', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, EMPTY],
        [CreateVenueSmartPairingCodeDocument, made],
      ]),
    );
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-devices-add'));
    expect(screen.getByTestId('field-name').props.value).toBe('Counter');
    fireEvent.press(screen.getByTestId(`venue-smart-add-device-role-${VenueDeviceRole.Kitchen}`));
    expect(screen.getByTestId('field-name').props.value).toBe('Kitchen');
    expect(
      screen.getByTestId(`venue-smart-add-device-role-${VenueDeviceRole.Kitchen}`).props[
        'aria-checked'
      ],
    ).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(mockRequest).toHaveBeenCalledWith(
      CreateVenueSmartPairingCodeDocument,
      { input: { venue_id: 'v1', role: VenueDeviceRole.Kitchen, device_name: 'Kitchen' } },
      { auth: true },
    );
    expect(screen.getByLabelText('QR code for the other phone').props.source).toEqual({
      uri: 'data:image/png;base64,QR482913',
    });
    expect(screen.getByTestId('venue-smart-pair-code')).toHaveTextContent('482 913');
    // This dialog does not move on by itself, so it does not claim to wait.
    expect(screen.queryByTestId('venue-smart-pair-waiting')).toBeNull();
    expect(screen.getByTestId('venue-smart-pair-countdown')).toHaveTextContent(
      /^Works for [45]:\d\d$/,
    );
    expect(
      screen.getByText(
        'On the other phone, open Venue Studio, tap Use as a venue device and scan this QR.',
      ),
    ).toBeTruthy();
  });

  it('keeps a typed name when the job changes, and refuses an empty one', async () => {
    serve(new Map([[VenueSmartDevicesDocument, EMPTY]]));
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-devices-add'));
    fireEvent.changeText(screen.getByTestId('field-name'), 'Bar tablet');
    fireEvent.press(screen.getByTestId(`venue-smart-add-device-role-${VenueDeviceRole.Manager}`));
    expect(screen.getByTestId('field-name').props.value).toBe('Bar tablet');
    fireEvent.changeText(screen.getByTestId('field-name'), '   ');
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(await screen.findByText('Give the device a name')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('says plainly when no code could be made, then closes and reloads the list on Cancel', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, EMPTY],
        [
          CreateVenueSmartPairingCodeDocument,
          new ApiError('Too many codes, wait a minute', 200, { code: 'RATE_LIMITED' }),
        ],
      ]),
    );
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-devices-add'));
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(screen.getByTestId('venue-smart-add-device-error')).toHaveTextContent(
      'Too many codes, wait a minute',
    );
    expect(mockWarn).toHaveBeenCalledWith('venue-smart', 'createPairingCode', {
      code: 'RATE_LIMITED',
    });
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-close')));
    expect(screen.queryByTestId('venue-smart-add-device-error')).toBeNull();
    await waitFor(() =>
      expect(
        mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartDevicesDocument),
      ).toHaveLength(2),
    );
  });

  it('says the code has run out once its time is up', async () => {
    const soon = pairingCode('100200', 1.2);
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, EMPTY],
        [CreateVenueSmartPairingCodeDocument, soon],
      ]),
    );
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-devices-add'));
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(screen.getByTestId('venue-smart-pair-countdown')).toHaveTextContent(
      /^Works for 0:0[12]$/,
    );
    expect(
      await screen.findByText('This code has run out. Get a new one.', {}, { timeout: 4000 }),
    ).toBeTruthy();
  });

  it('gets a fresh code on New code, and closes on Done', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, EMPTY],
        [CreateVenueSmartPairingCodeDocument, made],
      ]),
    );
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-devices-add'));
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(
      within(screen.getByTestId('venue-smart-add-device-submit')).getByText('New code'),
    ).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-submit')));
    expect(
      mockRequest.mock.calls.filter(([doc]) => doc === CreateVenueSmartPairingCodeDocument),
    ).toHaveLength(2);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-add-device-close')));
    expect(screen.queryByTestId('venue-smart-pair-code')).toBeNull();
  });
});
