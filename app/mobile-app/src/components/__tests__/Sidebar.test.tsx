import { fireEvent, screen, within } from '@testing-library/react-native';

import { Sidebar } from '@/components/Sidebar';
import { useQuickAccessStore } from '@/stores/quick-access.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { STUDIO_ROUTE } from '@/utils/studio-mode';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockLogout = jest.fn().mockResolvedValue(undefined);
const mockFlags: Record<string, boolean> = {};
// `me.is_email_verified` — false keeps the Host studio shut (useStudioEmailGate).
let mockEmailVerified: boolean | null = true;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    navigate: mockNavigate,
    push: mockPush,
    dispatch: jest.fn(),
  }),
  // The menu pushes its pages as a dispatched action; the name is what matters.
  StackActions: { push: (...args: unknown[]) => mockPush(...args) },
}));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => mockLogout }));
jest.mock('@/hooks/useActiveAds', () => ({
  useActiveAds: () => ({ ads: [], loading: false }),
}));
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({
    data: {
      me: {
        first_name: 'Asha',
        full_name: 'Asha Roy',
        email: 'a@duncit.com',
        roles: ['HOST'],
        is_email_verified: mockEmailVerified,
      },
    },
  }),
  useRoleLabels: () => ({ labelFor: (k: string) => k }),
}));
jest.mock('@/hooks/useAccount', () => ({ useAccount: () => ({ me: { first_name: 'Asha' } }) }));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string) => mockFlags[key] ?? false,
  // The menu reads the whole list (useMenuFlags): the same flags, as rows.
  usePublicFeatureFlags: () =>
    Object.entries(mockFlags).map(([key, enabled]) => ({ key, enabled })),
}));
let mockUnreadChats = 0;
jest.mock('@/hooks/useChatUnreadTotal', () => ({ useChatUnreadTotal: () => mockUnreadChats }));
jest.mock('@/hooks/usePolicies', () => ({
  usePublicPolicies: () => ({
    data: { publicPolicies: [{ id: '1', slug: 'terms', title: 'Terms' }] },
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useStudioModeStore.setState({ mode: 'USER' });
  useQuickAccessStore.setState({ raw: null });
  mockUnreadChats = 0;
  mockEmailVerified = true;
});

/** Opens one of the collapsed section cards. */
const expand = (id: string) => fireEvent.press(screen.getByTestId(`sidebar-section-${id}-toggle`));

describe('Sidebar', () => {
  it('renders as a full page (no drawer backdrop)', () => {
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.getByTestId('sidebar-panel')).toBeOnTheScreen();
    expect(screen.queryByTestId('sidebar-backdrop')).toBeNull();
  });

  it('badges the Chats tile with the unread count, and shows no badge at zero', () => {
    // The badge is aria-hidden (the count rides as the tile's hint), so the
    // visual check opts into hidden elements and the hint is the a11y check.
    const hidden = { includeHiddenElements: true };
    mockUnreadChats = 3;
    const { unmount } = renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(
      within(screen.getByTestId('sidebar-grid-chats')).getByTestId('sidebar-grid-badge', hidden),
    ).toHaveTextContent('3');
    expect(screen.getByHintText('3 unread')).toBeOnTheScreen();
    unmount();

    mockUnreadChats = 0;
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.queryByTestId('sidebar-grid-badge', hidden)).toBeNull();
    expect(screen.queryByHintText('3 unread')).toBeNull();
  });

  it('shows the profile card, Quick Access, the five collapsed sections, logout and app version', () => {
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.getByText('Asha Roy')).toBeOnTheScreen();
    expect(screen.getByText('Quick Access')).toBeOnTheScreen();
    expect(screen.getByTestId('sidebar-grid-pod-history')).toBeOnTheScreen();
    expect(screen.getByTestId('sidebar-grid-earn')).toBeOnTheScreen();
    for (const id of ['explore', 'work', 'shopping', 'account', 'support']) {
      expect(screen.getByTestId(`sidebar-section-${id}-toggle`)).toBeCollapsed();
    }
    // Collapsed: the rows inside a section are not drawn until it opens.
    expect(screen.queryByTestId('sidebar-switch-role')).toBeNull();
    expand('account');
    expect(screen.getByTestId('sidebar-section-account-toggle')).toBeExpanded();
    expect(screen.getByTestId('sidebar-switch-role')).toBeOnTheScreen();
    expect(screen.getByTestId('sidebar-item-saved')).toBeOnTheScreen();
    expect(screen.getByTestId('sidebar-logout')).toBeOnTheScreen();
    expect(screen.getByTestId('sidebar-app-version')).toHaveTextContent(/^App version /);
  });

  it('opens the profile from the identity card', () => {
    const onClose = jest.fn();
    renderWithProviders(<Sidebar onClose={onClose} />);
    fireEvent.press(screen.getByTestId('sidebar-identity'));
    // Pushed over the menu, which stays beneath for Back.
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('Profile');
  });

  it('pushes a Quick Access tile and section rows over the menu', () => {
    const onClose = jest.fn();
    renderWithProviders(<Sidebar onClose={onClose} />);
    fireEvent.press(screen.getByTestId('sidebar-grid-pod-history'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('PodHistory');
    // Refer & Earn lives in the Loyalty section.
    expand('loyalty');
    fireEvent.press(screen.getByTestId('sidebar-item-referral'));
    expect(mockPush).toHaveBeenCalledWith('Referral');
    expand('account');
    fireEvent.press(screen.getByTestId('sidebar-item-saved'));
    expect(mockPush).toHaveBeenCalledWith('Saved');
  });

  it('shows the completion nudge in the profile card and opens Account from it', () => {
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.getByTestId('profile-completion')).toBeOnTheScreen();
    expect(screen.getByText('Your profile is 10% complete')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('profile-completion-cta'));
    expect(mockPush).toHaveBeenCalledWith('Account');
  });

  it('switches into Host Studio and keeps the unified card layout', () => {
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expand('account');
    fireEvent.press(screen.getByTestId('sidebar-switch-role'));
    // Dismissing via the backdrop keeps the current (USER) mode.
    fireEvent.press(screen.getByTestId('studio-switch-backdrop'));
    expect(screen.getByTestId('sidebar-grid-pod-history')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('sidebar-switch-role'));
    fireEvent.press(screen.getByTestId('studio-switch-HOST'));
    fireEvent.press(screen.getByTestId('studio-switch-confirm'));
    // Every role now shares the same profile card layout — no studio-only list.
    expect(screen.getByTestId('sidebar-grid-pod-history')).toBeOnTheScreen();
    // The switch lands on the role's Studio screen, not its dashboard.
    expect(mockNavigate).toHaveBeenCalledWith(STUDIO_ROUTE.HOST);
  });

  it('will not switch into Host Studio on an unverified email, and offers to verify it instead', () => {
    mockEmailVerified = false;
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expand('account');
    fireEvent.press(screen.getByTestId('sidebar-switch-role'));
    fireEvent.press(screen.getByTestId('studio-switch-HOST'));
    expect(screen.getByTestId('studio-switch-email-gate')).toHaveTextContent(
      /Verify your email first/,
    );
    const confirm = screen.getByTestId('studio-switch-confirm');
    expect(confirm).toHaveTextContent('Verify email');
    fireEvent.press(confirm);
    expect(useStudioModeStore.getState().mode).toBe('USER');
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
    expect(mockNavigate).not.toHaveBeenCalledWith(STUDIO_ROUTE.HOST);
  });

  it('explains instead of opening the Studio entry on an unverified email', () => {
    mockEmailVerified = false;
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('sidebar-studio-options'));
    expect(screen.getByTestId('studio-email-gate-dialog')).toBeOnTheScreen();
    expect(screen.getByText('Verify your email first')).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalledWith(STUDIO_ROUTE.HOST);
    fireEvent.press(screen.getByTestId('studio-email-gate-dialog-confirm'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
    expect(mockPush).not.toHaveBeenCalledWith(STUDIO_ROUTE.HOST);
  });

  it('opens the Studio entry once the email is verified', () => {
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('sidebar-studio-options'));
    expect(screen.queryByTestId('studio-email-gate-dialog')).toBeNull();
    expect(mockPush).toHaveBeenCalledWith(STUDIO_ROUTE.HOST);
  });

  it('logs out from the footer', () => {
    const onClose = jest.fn();
    renderWithProviders(<Sidebar onClose={onClose} />);
    fireEvent.press(screen.getByTestId('sidebar-logout'));
    expect(onClose).toHaveBeenCalled();
    expect(mockLogout).toHaveBeenCalled();
  });

  it('expands the policies group and navigates to a policy', () => {
    const onClose = jest.fn();
    renderWithProviders(<Sidebar onClose={onClose} />);
    expand('support');
    expect(screen.queryByTestId('sidebar-policy-terms')).toBeNull();
    fireEvent.press(screen.getByText('Policies'));
    fireEvent.press(screen.getByTestId('sidebar-policy-terms'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('Policy', { slug: 'terms' });
  });

  it('closes from the close button', () => {
    const onClose = jest.fn();
    renderWithProviders(<Sidebar onClose={onClose} />);
    fireEvent.press(screen.getByTestId('sidebar-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers the mode and the colour themes in Appearance, and switches both', () => {
    const setPreference = jest.fn();
    const setTheme = jest.fn();
    const { useThemeStore } = jest.requireActual('@/stores/theme.store');
    const original = useThemeStore.getState();
    useThemeStore.setState({
      ...original,
      preference: 'dark',
      themeId: 'violet',
      setPreference,
      setTheme,
    });
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.getByTestId('sidebar-appearance')).toBeOnTheScreen();
    expect(screen.getByTestId('appearance-mode-dark').props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('appearance-mode-system'));
    expect(setPreference).toHaveBeenCalledWith('system');
    expect(screen.getByText('Ocean')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('appearance-theme-ocean'));
    expect(setTheme).toHaveBeenCalledWith('ocean');
    expect(screen.queryByTestId('appearance-theme-reset')).toBeNull();
    useThemeStore.setState(original);
  });

  it('offers a way back to Violet once another theme is chosen', () => {
    const setTheme = jest.fn();
    const { useThemeStore } = jest.requireActual('@/stores/theme.store');
    const original = useThemeStore.getState();
    useThemeStore.setState({ ...original, themeId: 'emerald', setTheme });
    renderWithProviders(<Sidebar onClose={jest.fn()} />);
    expect(screen.getByTestId('appearance-theme-emerald').props['aria-checked']).toBe(true);
    fireEvent.press(screen.getByTestId('appearance-theme-reset'));
    expect(setTheme).toHaveBeenCalledWith('violet');
    useThemeStore.setState(original);
  });
});
