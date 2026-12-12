import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { StudioAccessContext } from '../StudioAccessContext';
import { STUDIO_VARIANTS, type StudioVariant } from '@studio/variant/studioVariants';

import { AccessErrorScreen, CheckingAccessScreen, NoAccessScreen } from '../AccessStateScreens';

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
let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

const recheck = jest.fn();
const renderGate = (ui: React.ReactElement) =>
  renderWithProviders(
    <StudioAccessContext.Provider value={recheck}>{ui}</StudioAccessContext.Provider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockMe = { full_name: 'Asha Rao', username: 'asha' };
  mockStudio = STUDIO_VARIANTS.venue;
});

it('shows a loading state while the account is checked', () => {
  renderGate(<CheckingAccessScreen />);
  expect(screen.getByTestId('studio-gate-checking')).toBeTruthy();
  expect(screen.getByText('Checking your account…')).toBeTruthy();
  expect(screen.getByLabelText('Loading…')).toBeTruthy();
});

it('announces a failed check as an alert and retries or signs out', () => {
  renderGate(<AccessErrorScreen />);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.press(screen.getByTestId('studio-gate-retry'));
  expect(recheck).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId('studio-gate-sign-out'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

describe('NoAccessScreen', () => {
  it('blocks a non-owner of Venue Studio and offers the venue application', () => {
    renderGate(<NoAccessScreen />);
    expect(screen.getByRole('heading')).toBeTruthy();
    fireEvent.press(screen.getByTestId('studio-gate-apply'));
    expect(mockNavigate).toHaveBeenCalledWith('RegisterVenue');
  });

  it('names the signed-in account, falling back to the username', () => {
    const { unmount } = renderGate(<NoAccessScreen />);
    expect(screen.getByText('Signed in as Asha Rao')).toBeTruthy();
    unmount();
    mockMe = { full_name: '', username: 'asha' };
    renderGate(<NoAccessScreen />);
    expect(screen.getByText('Signed in as asha')).toBeTruthy();
  });

  it('shows no account line when the profile has no name', () => {
    mockMe = undefined;
    renderGate(<NoAccessScreen />);
    expect(screen.queryByTestId('studio-gate-account')).toBeNull();
  });

  it('looks again on coming back, not on first arrival', () => {
    renderGate(<NoAccessScreen />);
    mockFocus();
    expect(recheck).not.toHaveBeenCalled();
    mockFocus();
    expect(recheck).toHaveBeenCalledTimes(1);
  });
});

describe('NoAccessScreen in each studio app', () => {
  it.each([
    ['host', 'You’re not a host yet', 'Become a host', 'BecomeHost'],
    ['club', 'You don’t run a club yet', 'Become a club admin', 'BeClubAdmin'],
    ['brand', 'No brand on this account', 'Partner with Duncit', 'Earn'],
  ] as const)('%s: says who the app is for and opens its application', (id, title, cta, route) => {
    mockStudio = STUDIO_VARIANTS[id];
    renderGate(<NoAccessScreen />);
    expect(screen.getByRole('heading').props.children).toBe(title);
    fireEvent.press(screen.getByText(cta));
    expect(mockNavigate).toHaveBeenCalledWith(route);
  });
});
