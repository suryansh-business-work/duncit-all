import type { ReactNode } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { ACCOUNT_ROWS, AccountTabScreen } from '../AccountTabScreen';

const mockNavigate = jest.fn();
const mockLogout = jest.fn(() => Promise.resolve());
let mockMe: { full_name?: string; username?: string } | undefined;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@studio/components/StudioTabScreen', () => ({
  StudioTabScreen: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: mockMe } }) }));
const mockConstants: { expoConfig: { version?: string } | null } = { expoConfig: null };
// The real constants (other modules read them while loading, before this file's
// state exists), with the build's version under the test's control afterwards.
jest.mock('expo-constants', () => {
  const actual = jest.requireActual('expo-constants').default;
  const constants = new Proxy(actual, {
    get: (target, key) =>
      key === 'expoConfig' && mockConstants ? mockConstants.expoConfig : target[key],
  });
  return { __esModule: true, default: constants };
});
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => mockLogout }));

beforeEach(() => {
  jest.clearAllMocks();
  mockMe = { full_name: 'Asha Rao', username: 'asha' };
  mockConstants.expoConfig = { version: '1.0.0' };
});

it('names the account, falling back to the username', () => {
  const { unmount } = renderWithProviders(<AccountTabScreen />);
  expect(screen.getByTestId('studio-account-name')).toHaveTextContent('Asha Rao');
  unmount();
  mockMe = { full_name: '', username: 'asha' };
  renderWithProviders(<AccountTabScreen />);
  expect(screen.getByTestId('studio-account-name')).toHaveTextContent('asha');
});

it('hides the name line until the profile loads', () => {
  mockMe = undefined;
  renderWithProviders(<AccountTabScreen />);
  expect(screen.queryByTestId('studio-account-name')).toBeNull();
});

it.each(ACCOUNT_ROWS.map((row) => row.route))('opens %s from its row', (route) => {
  renderWithProviders(<AccountTabScreen />);
  fireEvent.press(screen.getByTestId(`studio-account-${route}`));
  expect(mockNavigate).toHaveBeenCalledWith(route);
});

it('signs out', () => {
  renderWithProviders(<AccountTabScreen />);
  fireEvent.press(screen.getByTestId('studio-account-sign-out'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

it('shows the app version, blank when the build has none', () => {
  const { unmount } = renderWithProviders(<AccountTabScreen />);
  expect(screen.getByTestId('studio-account-version')).toHaveTextContent('Version 1.0.0');
  unmount();
  mockConstants.expoConfig = null;
  renderWithProviders(<AccountTabScreen />);
  expect(screen.getByTestId('studio-account-version')).toHaveTextContent(/^Version\s*$/);
});
