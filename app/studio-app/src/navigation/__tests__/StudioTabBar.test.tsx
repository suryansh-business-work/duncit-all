import { fireEvent, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { renderWithProviders } from '@/utils/test-utils';
import { StudioTabBar } from '../StudioTabBar';
import type { StudioTab } from '@/studio/tabs/tabs';

const routes = [
  { key: 'h', name: 'HomeTab' },
  { key: 's', name: 'StudioTab' },
  { key: 'x', name: 'Stray' },
  { key: 'a', name: 'AccountTab' },
];

function renderBar(index: number, defaultPrevented = false, tabs?: readonly StudioTab[]) {
  const navigation = { emit: jest.fn(() => ({ defaultPrevented })), navigate: jest.fn() };
  const props = { state: { index, routes }, navigation } as unknown as BottomTabBarProps;
  renderWithProviders(<StudioTabBar {...props} tabs={tabs} />);
  return navigation;
}

it('shows the three tabs, marking the open one', () => {
  renderBar(1);
  expect(screen.getByTestId('studio-tab-HomeTab').props['aria-selected']).toBe(false);
  expect(screen.getByTestId('studio-tab-StudioTab').props['aria-selected']).toBe(true);
  expect(screen.getByText('Dashboard')).toBeTruthy();
  expect(screen.getByText('Account')).toBeTruthy();
});

it('skips a route that is not one of its tabs', () => {
  renderBar(0);
  expect(screen.queryByTestId('studio-tab-Stray')).toBeNull();
});

it('moves to another tab after announcing the press', () => {
  const navigation = renderBar(0);
  fireEvent.press(screen.getByTestId('studio-tab-AccountTab'));
  expect(navigation.emit).toHaveBeenCalledWith({
    type: 'tabPress',
    target: 'a',
    canPreventDefault: true,
  });
  expect(navigation.navigate).toHaveBeenCalledWith('AccountTab');
});

it('stays put on the open tab, or when a listener prevents the move', () => {
  let navigation = renderBar(0);
  fireEvent.press(screen.getByTestId('studio-tab-HomeTab'));
  expect(navigation.navigate).not.toHaveBeenCalled();
  screen.unmount();
  navigation = renderBar(0, true);
  fireEvent.press(screen.getByTestId('studio-tab-StudioTab'));
  expect(navigation.navigate).not.toHaveBeenCalled();
});

it('shows only the tabs it is given, skipping routes kept without a button', () => {
  renderBar(0, false, [{ name: 'HomeTab', labelKey: 'studioApp.tabs.home', icon: 'home' }]);
  expect(screen.getByText('Home')).toBeTruthy();
  expect(screen.queryByTestId('studio-tab-StudioTab')).toBeNull();
  expect(screen.queryByTestId('studio-tab-AccountTab')).toBeNull();
});
