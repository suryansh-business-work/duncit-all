import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueDeviceRole } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { DevicesScreen } from '../DevicesScreen';
import {
  RenameVenueSmartDeviceDocument,
  RevokeVenueSmartDeviceDocument,
  SetVenueSmartDeviceRoleDocument,
  VenueSmartDevicesDocument,
} from '../queries';
import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { COUNTER, LIST } from '../__fixtures__/devices';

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

describe('One device and its options', () => {
  const open = async () => {
    renderWithProviders(<DevicesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-device-d1'));
    expect(screen.getByTestId('venue-smart-device-dialog')).toBeTruthy();
  };

  it('renames it and reloads the list', async () => {
    const rename = jest.fn((vars: { name: string }) => ({
      renameVenueDevice: { ...COUNTER, name: vars.name },
    }));
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, LIST],
        [RenameVenueSmartDeviceDocument, rename],
      ]),
    );
    await open();
    expect(screen.getByTestId('field-name').props.value).toBe('Front counter');
    fireEvent.changeText(screen.getByTestId('field-name'), ' Till 1 ');
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-device-rename')));
    expect(rename).toHaveBeenCalledWith({ device_id: 'd1', name: 'Till 1' });
    expect(screen.queryByTestId('venue-smart-device-dialog')).toBeNull();
    expect(
      mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartDevicesDocument),
    ).toHaveLength(2);
  });

  it('refuses a name longer than 60 characters', async () => {
    serve(new Map([[VenueSmartDevicesDocument, LIST]]));
    await open();
    fireEvent.changeText(screen.getByTestId('field-name'), 'x'.repeat(61));
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-device-rename')));
    expect(screen.getByText('Use at most 60 characters')).toBeTruthy();
  });

  it('changes what it does', async () => {
    const setRole = jest.fn(() => ({
      setVenueDeviceRole: { ...COUNTER, role: VenueDeviceRole.Manager },
    }));
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, LIST],
        [SetVenueSmartDeviceRoleDocument, setRole],
      ]),
    );
    await open();
    await act(async () =>
      fireEvent.press(screen.getByTestId(`venue-smart-device-role-${VenueDeviceRole.Manager}`)),
    );
    expect(setRole).toHaveBeenCalledWith({ device_id: 'd1', role: VenueDeviceRole.Manager });
    expect(screen.queryByTestId('venue-smart-device-dialog')).toBeNull();
  });

  it('shows the server sentence when a change is refused and stays open', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, LIST],
        [
          SetVenueSmartDeviceRoleDocument,
          new ApiError('Only the owner can do that', 200, { code: 'VENUE_DEVICE_FORBIDDEN' }),
        ],
      ]),
    );
    await open();
    await act(async () =>
      fireEvent.press(screen.getByTestId(`venue-smart-device-role-${VenueDeviceRole.Camera}`)),
    );
    expect(screen.getByTestId('venue-smart-device-error')).toHaveTextContent(
      'Only the owner can do that',
    );
    expect(screen.getByTestId('venue-smart-device-dialog')).toBeTruthy();
  });

  it('removes it only after a confirmation, and can be cancelled', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, LIST],
        [RevokeVenueSmartDeviceDocument, { revokeVenueDevice: { id: 'd1' } }],
      ]),
    );
    await open();
    fireEvent.press(screen.getByTestId('venue-smart-device-remove'));
    expect(screen.getByText('Remove Front counter?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-device-remove-confirm-cancel'));
    expect(screen.getByTestId('venue-smart-device-dialog')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-device-remove'));
    await act(async () =>
      fireEvent.press(screen.getByTestId('venue-smart-device-remove-confirm-confirm')),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      RevokeVenueSmartDeviceDocument,
      { device_id: 'd1' },
      { auth: true },
    );
    expect(screen.queryByTestId('venue-smart-device-dialog')).toBeNull();
  });

  it('keeps the device and says why when removing fails', async () => {
    serve(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, LIST],
        [RevokeVenueSmartDeviceDocument, new Error('')],
      ]),
    );
    await open();
    fireEvent.press(screen.getByTestId('venue-smart-device-remove'));
    await act(async () =>
      fireEvent.press(screen.getByTestId('venue-smart-device-remove-confirm-confirm')),
    );
    expect(screen.getByTestId('venue-smart-device-error')).toHaveTextContent(
      'That did not save. Please try again.',
    );
  });

  it('closes from its close control', async () => {
    serve(new Map([[VenueSmartDevicesDocument, LIST]]));
    await open();
    fireEvent.press(screen.getByTestId('venue-smart-device-dialog-close'));
    expect(screen.queryByTestId('venue-smart-device-dialog')).toBeNull();
  });
});
