import { Text } from 'react-native';
import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { VenueTabScreen } from '../VenueTabScreen';

jest.mock('../VenuePicker', () => {
  const { View } = jest.requireActual('react-native');
  return { VenuePicker: () => <View testID="picker" /> };
});
jest.mock('@/components/notifications', () => {
  const { View } = jest.requireActual('react-native');
  return { NotificationsBell: () => <View testID="bell" /> };
});
jest.mock('@/hooks/useBottomNavSpace', () => ({ useBottomNavSpace: () => 96 }));

it('frames a tab with the venue picker, the bell and its content', () => {
  renderWithProviders(
    <VenueTabScreen testID="tab">
      <Text>content</Text>
    </VenueTabScreen>,
  );
  expect(screen.getByTestId('tab')).toBeTruthy();
  expect(screen.getByTestId('picker')).toBeTruthy();
  expect(screen.getByTestId('bell')).toBeTruthy();
  expect(screen.getByText('content')).toBeTruthy();
});
