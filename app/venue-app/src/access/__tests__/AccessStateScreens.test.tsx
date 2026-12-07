import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { VenueAccessContext } from '../VenueAccessContext';
import { AccessErrorScreen, CheckingAccessScreen, NoVenueScreen } from '../AccessStateScreens';

const mockNavigate = jest.fn();
let mockFocus: () => void = () => undefined;
const mockLogout = jest.fn(() => Promise.resolve());
let mockMe: { full_name?: string; username?: string } | undefined;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (cb: () => void) => {
    mockFocus = cb;
  },
}));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => mockLogout }));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: mockMe } }) }));

const recheck = jest.fn();
const renderGate = (ui: React.ReactElement) =>
  renderWithProviders(
    <VenueAccessContext.Provider value={recheck}>{ui}</VenueAccessContext.Provider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockMe = { full_name: 'Asha Rao', username: 'asha' };
});

it('shows a loading state while the account is checked', () => {
  renderGate(<CheckingAccessScreen />);
  expect(screen.getByTestId('venue-gate-checking')).toBeTruthy();
  expect(screen.getByText('Checking your venues…')).toBeTruthy();
  expect(screen.getByLabelText('Loading…')).toBeTruthy();
});

it('announces a failed check as an alert and retries or signs out', () => {
  renderGate(<AccessErrorScreen />);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.press(screen.getByTestId('venue-gate-retry'));
  expect(recheck).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('venue-gate-sign-out'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

describe('NoVenueScreen', () => {
  it('blocks a non-owner and offers the venue application', () => {
    renderGate(<NoVenueScreen />);
    expect(screen.getByRole('heading')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-gate-register'));
    expect(mockNavigate).toHaveBeenCalledWith('RegisterVenue');
  });

  it('names the signed-in account, falling back to the username', () => {
    const { unmount } = renderGate(<NoVenueScreen />);
    expect(screen.getByText('Signed in as Asha Rao')).toBeTruthy();
    unmount();
    mockMe = { full_name: '', username: 'asha' };
    renderGate(<NoVenueScreen />);
    expect(screen.getByText('Signed in as asha')).toBeTruthy();
  });

  it('shows no account line when the profile has no name', () => {
    mockMe = undefined;
    renderGate(<NoVenueScreen />);
    expect(screen.queryByTestId('venue-gate-account')).toBeNull();
  });

  it('looks again on coming back, not on first arrival', () => {
    renderGate(<NoVenueScreen />);
    mockFocus();
    expect(recheck).not.toHaveBeenCalled();
    mockFocus();
    expect(recheck).toHaveBeenCalledTimes(1);
  });
});
