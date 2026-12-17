import { fireEvent, screen } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
// The member specifier: inside a studio app it is this app's override.
import { ThisPhoneCameraEntry } from '@/venueSmart/cameras/ThisPhoneCameraEntry';

const mockNavigate = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] = [];
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

beforeEach(() => mockNavigate.mockReset());

it('opens the camera runtime on this phone instead of sending it to the store', () => {
  mockFlags = [{ key: VENUE_SMART_FLAGS.PHONE_CAMERAS, enabled: true }];
  renderWithProviders(<ThisPhoneCameraEntry />);
  expect(screen.queryByTestId('venue-smart-camera-get-studio')).toBeNull();
  fireEvent.press(screen.getByTestId('venue-smart-camera-count-here'));
  expect(screen.getByText('Count with this phone')).toBeTruthy();
  expect(mockNavigate).toHaveBeenCalledWith('VenueSmartPhoneCamera');
});

it('shows nothing while phone cameras are switched off', () => {
  mockFlags = [{ key: VENUE_SMART_FLAGS.NETWORK_CAMERAS, enabled: true }];
  renderWithProviders(<ThisPhoneCameraEntry />);
  expect(screen.queryByTestId('venue-smart-camera-count-here')).toBeNull();
});
