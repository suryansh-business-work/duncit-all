import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { StudioAccessContext } from '../StudioAccessContext';

import { AccessErrorScreen, CheckingAccessScreen } from '../AccessStateScreens';

const mockLogout = jest.fn(() => Promise.resolve());
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => mockLogout }));

const recheck = jest.fn();
const renderGate = (ui: React.ReactElement) =>
  renderWithProviders(
    <StudioAccessContext.Provider value={recheck}>{ui}</StudioAccessContext.Provider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
});

it('shows a loading state while the account is checked', () => {
  renderGate(<CheckingAccessScreen />);
  expect(screen.getByTestId('studio-gate-checking')).toBeTruthy();
  expect(screen.getByText('Checking your account…')).toBeTruthy();
  expect(screen.getByLabelText('Loading…')).toBeTruthy();
  expect(screen.UNSAFE_getByProps({ name: 'hourglass-top' })).toBeTruthy();
});

it('announces a failed check as an alert and retries or signs out', () => {
  renderGate(<AccessErrorScreen />);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.press(screen.getByTestId('studio-gate-retry'));
  expect(recheck).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('studio-gate-sign-out'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});
