import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { renderWithTheme } from '@/test-utils';
import { useAuthStore } from '@/stores/auth.store';
import { MoreScreen } from '../more/MoreScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
// The row reads its own public query; BrandSocialRow is covered in brand-social.test.
jest.mock('@/features/brand-social/useBrandSocialLinks', () => ({
  useBrandSocialLinks: () => ({
    links: [{ platform: 'YOUTUBE', url: 'https://youtube.com/@duncit', tooltip: '' }],
    loading: false,
  }),
}));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  setOptions: jest.fn(),
  // The tab screen listens for being switched to (scroll back to the top).
  getState: jest.fn(() => ({ index: 0 })),
  addListener: jest.fn(() => jest.fn()),
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ key: 'More' }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({
    user: {
      user_id: 'u1',
      first_name: 'Asha',
      last_name: 'Rao',
      email: 'asha@duncit.com',
      roles: [],
    },
  });
});

describe('MoreScreen', () => {
  it('ends on the Follow Duncit row, as the portal’s profile menu does', () => {
    renderWithTheme(<MoreScreen />);
    expect(screen.getByTestId('more-brand-social')).toBeOnTheScreen();
    expect(screen.getByLabelText('YouTube (opens in a new tab)')).toBeOnTheScreen();
  });

  it('shows who is signed in, then the portal’s groups as sections of their pages', () => {
    renderWithTheme(<MoreScreen />);
    expect(screen.getByText('Asha Rao')).toBeOnTheScreen();
    expect(screen.getByText('asha@duncit.com')).toBeOnTheScreen();
    expect(screen.getByTestId('more-section-leads')).toBeOnTheScreen();
    expect(screen.getByTestId('nav-dashboard')).toBeOnTheScreen();
    // Pages inside nested groups are listed directly, no drill-down needed.
    expect(screen.getByTestId('nav-amenities')).toBeOnTheScreen();
    // Reminders is a bottom tab, so More leaves it out.
    expect(screen.queryByTestId('nav-reminders')).toBeNull();
  });

  it('opens a screen, a kind’s lead list or a managed list', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.press(screen.getByTestId('nav-dashboard'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Dashboard');
    fireEvent.press(screen.getByTestId('nav-ecommLeads'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('LeadList', { kind: 'ECOMM_LEAD' });
    fireEvent.press(screen.getByTestId('nav-eventSuitability'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('ManagedOptions', {
      group: 'EVENT_SUITABILITY',
    });
  });

  it('opens the person’s own AI usage', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.press(screen.getByTestId('more-ai-usage'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('AiUsage');
  });

  it('opens the profile from the card, which names the roles as the portal’s avatar menu does', () => {
    useAuthStore.setState({
      user: {
        user_id: 'u1',
        first_name: 'Asha',
        last_name: 'Rao',
        email: 'asha@duncit.com',
        roles: ['CRM_MANAGER', 'HOST', 'USER'],
      },
    });
    renderWithTheme(<MoreScreen />);
    const card = screen.getByTestId('more-profile');
    expect(within(card).getByText('CRM MANAGER +2')).toBeOnTheScreen();
    fireEvent.press(card);
    expect(mockNav.navigate).toHaveBeenCalledWith('Profile');
  });

  it('opens the portal header’s tools: the Agent, Ask Bot and the background tasks', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.press(screen.getByTestId('more-agent'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Agent');
    fireEvent.press(screen.getByTestId('more-ask-bot'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('AskBots');
    fireEvent.press(screen.getByTestId('more-background-jobs'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('BackgroundJobs');
  });

  it('opens the app’s settings', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.press(screen.getByTestId('more-settings'));
    expect(mockNav.navigate).toHaveBeenCalledWith('Settings');
  });

  it('asks before signing out, and stays signed in on cancel', async () => {
    const signOut = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signOut });
    renderWithTheme(<MoreScreen />);
    fireEvent.press(screen.getByTestId('more-sign-out'));
    fireEvent.press(screen.getByTestId('more-sign-out-confirm-cancel'));
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('more-sign-out'));
    fireEvent.press(screen.getByTestId('more-sign-out-confirm-confirm'));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  });

  it('finds a page by its name or its group, and clears back to the whole list', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.changeText(screen.getByTestId('more-search'), ' MOVE ');
    const found = screen.getByTestId('more-found-moveLeads');
    expect(within(found).getByText('Move leads')).toBeOnTheScreen();
    expect(within(found).getByText('Tools')).toBeOnTheScreen();
    expect(screen.queryByTestId('more-profile')).toBeNull();
    fireEvent.press(found);
    expect(mockNav.navigate).toHaveBeenLastCalledWith('MoveLeads');
    // Every word has to match, in the name or the group.
    fireEvent.changeText(screen.getByTestId('more-search'), 'venues amenities');
    expect(screen.getByTestId('more-found-amenities')).toBeOnTheScreen();
    expect(screen.queryByTestId('more-found-eventSuitability')).toBeNull();
    fireEvent.press(screen.getByTestId('more-search-clear'));
    expect(screen.getByTestId('more-profile')).toBeOnTheScreen();
    expect(screen.queryByTestId('more-search-results')).toBeNull();
  });

  it('finds the pages the tabs hold and the app’s own pages', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.changeText(screen.getByTestId('more-search'), 'dialer');
    fireEvent.press(screen.getByTestId('more-found-tab-dialer'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Tabs', { screen: 'Dialer' });
    fireEvent.changeText(screen.getByTestId('more-search'), 'reminders');
    fireEvent.press(screen.getByTestId('more-found-reminders'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Tabs', { screen: 'Reminders' });
    fireEvent.changeText(screen.getByTestId('more-search'), 'your profile');
    fireEvent.press(screen.getByTestId('more-found-profile'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('Profile');
  });

  it('says when nothing matches', () => {
    renderWithTheme(<MoreScreen />);
    fireEvent.changeText(screen.getByTestId('more-search'), 'payroll');
    expect(screen.getByText('No menu items match.')).toBeOnTheScreen();
  });

  it('falls back to the app’s name when the account has no name', () => {
    useAuthStore.setState({ user: { user_id: 'u2', roles: [] } });
    renderWithTheme(<MoreScreen />);
    expect(screen.getAllByText('Duncit CRM').length).toBeGreaterThan(0);
  });
});
