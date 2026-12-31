import { Text } from 'react-native';
import { screen, within } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';
import { SESSION } from '@studio/venueSmart/device/__fixtures__/device';
import { useDeviceSessionStore } from '@studio/venueSmart/device/deviceSession.store';
import { StudioTabScreen } from '../StudioTabScreen';

let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

jest.mock('@/studio/components/VenuePicker', () => {
  const { View } = jest.requireActual('react-native');
  return { VenuePicker: () => <View testID="picker" /> };
});
jest.mock('@/components/notifications', () => {
  const { View } = jest.requireActual('react-native');
  return { NotificationsBell: () => <View testID="bell" /> };
});
jest.mock('@/hooks/useBottomNavSpace', () => ({ useBottomNavSpace: () => 96 }));

beforeEach(() => {
  mockStudio = STUDIO_VARIANTS.venue;
  useDeviceSessionStore.setState({ session: null });
});

it('frames a tab with the venue picker, the bell and its content', () => {
  renderWithProviders(
    <StudioTabScreen testID="tab">
      <Text>content</Text>
    </StudioTabScreen>,
  );
  expect(screen.getByTestId('tab')).toBeTruthy();
  expect(screen.getByTestId('picker')).toBeTruthy();
  expect(screen.getByTestId('bell')).toBeTruthy();
  expect(screen.getByText('content')).toBeTruthy();
});

it('shows the app’s glyph and name, not the venue picker, in the other apps', () => {
  mockStudio = STUDIO_VARIANTS.club;
  renderWithProviders(
    <StudioTabScreen testID="tab">
      <Text>content</Text>
    </StudioTabScreen>,
  );
  expect(screen.queryByTestId('picker')).toBeNull();
  expect(within(screen.getByTestId('studio-title')).getByText('Club Admin Studio')).toBeTruthy();
  expect(screen.getByTestId('bell')).toBeTruthy();
});

it.each([
  ['host', 'Host Studio'],
  ['brand', 'Brand Studio'],
  ['gig', 'Gig Jobs'],
] as const)('names the %s app along the top', (id, name) => {
  mockStudio = STUDIO_VARIANTS[id];
  renderWithProviders(
    <StudioTabScreen testID="tab">
      <Text>content</Text>
    </StudioTabScreen>,
  );
  expect(within(screen.getByTestId('studio-title')).getByText(name)).toBeTruthy();
});

it('shows a paired venue device its venue name, with no picker and no bell', () => {
  useDeviceSessionStore.setState({ session: SESSION });
  renderWithProviders(
    <StudioTabScreen testID="tab">
      <Text>content</Text>
    </StudioTabScreen>,
  );
  expect(within(screen.getByTestId('device-venue-title')).getByText('Blue Cup Cafe')).toBeTruthy();
  expect(screen.queryByTestId('picker')).toBeNull();
  expect(screen.queryByTestId('bell')).toBeNull();
  expect(screen.getByText('content')).toBeTruthy();
});
