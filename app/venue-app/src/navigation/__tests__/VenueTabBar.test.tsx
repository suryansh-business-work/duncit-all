import { fireEvent, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { renderWithProviders } from '@/utils/test-utils';
import { VenueTabBar } from '../VenueTabBar';

const routes = [
  { key: 'h', name: 'HomeTab' },
  { key: 's', name: 'StudioTab' },
  { key: 'x', name: 'Stray' },
  { key: 'a', name: 'AccountTab' },
];

function renderBar(index: number, defaultPrevented = false) {
  const navigation = { emit: jest.fn(() => ({ defaultPrevented })), navigate: jest.fn() };
  const props = { state: { index, routes }, navigation } as unknown as BottomTabBarProps;
  renderWithProviders(<VenueTabBar {...props} />);
  return navigation;
}

it('shows the three tabs, marking the open one', () => {
  renderBar(1);
  expect(screen.getByTestId('venue-tab-HomeTab').props['aria-selected']).toBe(false);
  expect(screen.getByTestId('venue-tab-StudioTab').props['aria-selected']).toBe(true);
  expect(screen.getByText('Dashboard')).toBeTruthy();
  expect(screen.getByText('Account')).toBeTruthy();
});

it('skips a route that is not one of its tabs', () => {
  renderBar(0);
  expect(screen.queryByTestId('venue-tab-Stray')).toBeNull();
});

it('moves to another tab after announcing the press', () => {
  const navigation = renderBar(0);
  fireEvent.press(screen.getByTestId('venue-tab-AccountTab'));
  expect(navigation.emit).toHaveBeenCalledWith({
    type: 'tabPress',
    target: 'a',
    canPreventDefault: true,
  });
  expect(navigation.navigate).toHaveBeenCalledWith('AccountTab');
});

it('stays put on the open tab, or when a listener prevents the move', () => {
  let navigation = renderBar(0);
  fireEvent.press(screen.getByTestId('venue-tab-HomeTab'));
  expect(navigation.navigate).not.toHaveBeenCalled();
  screen.unmount();
  navigation = renderBar(0, true);
  fireEvent.press(screen.getByTestId('venue-tab-StudioTab'));
  expect(navigation.navigate).not.toHaveBeenCalled();
});
