import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { EditAccountDialog } from '@/components/account/EditAccountDialog';
import { AccountScreen } from '@/screens/AccountScreen';
import { useAccount } from '@/hooks/useAccount';
import { useLogout } from '@/hooks/useLogout';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useAccount', () => ({ useAccount: jest.fn() }));
jest.mock('@/hooks/useLogout', () => ({ useLogout: jest.fn() }));
jest.mock('@/hooks/useMe', () => ({ useRoleLabels: () => ({ labelFor: (k: string) => k }) }));
jest.mock('@/hooks/useLocations', () => ({ useLocations: () => ({ locations: [] }) }));
// The avatar's photo/story interactions are covered in profile-avatar.test; the
// stub exposes an onChanged trigger so the screen's refresh closure stays covered.
jest.mock('@/components/profile/ProfileAvatar', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    ProfileAvatar: ({ onChanged }: { onChanged?: () => void }) => (
      <Pressable testID="avatar-changed" onPress={() => onChanged?.()} />
    ),
  };
});
// Connected accounts (Google connect/disconnect) loads its own data and drives
// the native Google sign-in; the screen only has to place it.
jest.mock('@/components/account/ConnectedAccountsSection', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { ConnectedAccountsSection: () => <View testID="connected-accounts" /> };
});
// Duncit's profiles come from their own public query; the row itself is covered in BrandSocialRow.test.
jest.mock('@/hooks/useBrandSocialLinks', () => ({
  useBrandSocialLinks: () => ({
    links: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/duncit', tooltip: '' }],
    loading: false,
  }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));

const mockedUseAccount = useAccount as jest.Mock;
const mockedUseLogout = useLogout as jest.Mock;
const logout = jest.fn().mockResolvedValue(undefined);
const updateProfile = jest.fn().mockResolvedValue(undefined);
const refresh = jest.fn().mockResolvedValue(undefined);

const me = {
  user_id: 'u1',
  first_name: 'Riya',
  last_name: 'Sharma',
  full_name: 'Riya Sharma',
  email: 'riya@duncit.com',
  phone_number: '9876543210',
  phone_extension: '+91',
  whatsapp_number: '',
  whatsapp_extension: '+91',
  profile_photo: null,
  bio: 'Hi',
  city: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  dob: '1995-01-01',
  roles: ['USER'],
  status: 'ACTIVE',
  created_at: '2024-01-01',
};
const health = { base_score: 100, delta_sum: 0, total_score: 100, band: 'GREEN', adjustments: [] };

function setAccount(over: Record<string, unknown> = {}) {
  mockedUseAccount.mockReturnValue({
    me,
    health,
    isLoading: false,
    error: undefined,
    updateProfile,
    updateVisibility: jest.fn().mockResolvedValue(undefined),
    refresh,
    ...over,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedUseLogout.mockReturnValue(logout);
  setAccount();
});

describe('AccountScreen', () => {
  it('shows the loading skeleton', () => {
    setAccount({ me: null, isLoading: true });
    renderWithProviders(<AccountScreen />);
    expect(screen.getByTestId('account-loading')).toBeOnTheScreen();
  });

  it('shows an error/empty state', () => {
    setAccount({ me: null, isLoading: false, error: new Error('x') });
    renderWithProviders(<AccountScreen />);
    expect(screen.getByTestId('account-error')).toBeOnTheScreen();
  });

  it('renders info rows, health and wires actions', () => {
    renderWithProviders(<AccountScreen />);
    expect(screen.getByText('riya@duncit.com')).toBeOnTheScreen();
    expect(screen.getByText('Pune · Maharashtra · India')).toBeOnTheScreen();
    expect(screen.getByTestId('account-health')).toBeOnTheScreen();
    // Connected accounts now opens from its row.
    expect(screen.queryByTestId('connected-accounts')).toBeNull();
    fireEvent.press(screen.getByTestId('settings-connected'));
    expect(screen.getByTestId('connected-accounts')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('settings-connected-sheet-close'));
    fireEvent.press(screen.getByTestId('account-health'));
    expect(mockNavigate).toHaveBeenCalledWith('AccountHealth');

    // Privacy & data sits right after Communication Preferences.
    fireEvent.press(screen.getByTestId('privacy-entry'));
    expect(mockNavigate).toHaveBeenCalledWith('Privacy');
    expect(screen.getByText('Tracking choices and a copy of your data')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('avatar-changed'));
    expect(refresh).toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('account-logout'));
    expect(logout).toHaveBeenCalled();

    // The Hosts & Venues card was removed from this screen; those journeys
    // start from the sidebar now.
    expect(screen.queryByTestId('account-hosts-venues-discover')).toBeNull();
  });

  it('opens and closes the edit dialog', async () => {
    renderWithProviders(<AccountScreen />);
    fireEvent.press(screen.getByTestId('account-edit'));
    await waitFor(() => expect(screen.getByTestId('account-edit-submit')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('edit-account-close'));
    await waitFor(() => expect(screen.queryByTestId('account-edit-submit')).toBeNull());
  });

  it('opens the attendee name and security sheets from their rows', () => {
    renderWithProviders(<AccountScreen />);
    fireEvent.press(screen.getByTestId('settings-attendee-name'));
    expect(screen.getByTestId('attendee-name-card')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('settings-security'));
    expect(screen.getByTestId('security-section')).toBeOnTheScreen();
  });

  it('opens the editor from a detail row and from Finish', async () => {
    renderWithProviders(<AccountScreen />);
    fireEvent.press(screen.getByTestId('account-info-row-Phone'));
    await waitFor(() => expect(screen.getByTestId('account-edit-submit')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('edit-account-close'));
    await waitFor(() => expect(screen.queryByTestId('account-edit-submit')).toBeNull());
    fireEvent.press(screen.getByTestId('profile-completion-finish'));
    await waitFor(() => expect(screen.getByTestId('account-edit-submit')).toBeOnTheScreen());
  });

  it('opens Communication Preferences from its row', () => {
    renderWithProviders(<AccountScreen />);
    fireEvent.press(screen.getByTestId('comm-preference-entry'));
    expect(mockNavigate).toHaveBeenCalledWith('CommPreference');
  });

  it('reloads the account when a contact change is proved in the editor', async () => {
    renderWithProviders(<AccountScreen />);
    fireEvent.press(screen.getByTestId('account-edit'));
    await waitFor(() => expect(screen.getByTestId('account-edit-submit')).toBeOnTheScreen());
    screen.UNSAFE_getByType(EditAccountDialog).props.onContactChanged();
    expect(refresh).toHaveBeenCalled();
  });

  it('ends Profile Settings on the Follow Duncit row', () => {
    renderWithProviders(<AccountScreen />);
    expect(screen.getByTestId('account-brand-social')).toBeOnTheScreen();
    expect(screen.getByLabelText('Instagram (opens in a new tab)')).toBeOnTheScreen();
  });

  it('hides the health card when there is no score', () => {
    setAccount({ me: { ...me, roles: ['HOST', 'VENUE_OWNER'] }, health: null });
    renderWithProviders(<AccountScreen />);
    expect(screen.queryByTestId('account-health')).toBeNull();
  });

  it('renders the email/dob/phone fallbacks when fields are empty', () => {
    setAccount({
      me: { ...me, email: '', phone_number: '', city: '', state: '', country: '', dob: '' },
    });
    renderWithProviders(<AccountScreen />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('trims an empty phone extension', () => {
    setAccount({ me: { ...me, phone_extension: '' } });
    renderWithProviders(<AccountScreen />);
    expect(screen.getByText('9876543210')).toBeOnTheScreen();
  });
});
