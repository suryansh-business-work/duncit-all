import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import MenuPanel from '../MenuPanel';

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
});

const colorState = {
  mode: 'light' as 'light' | 'dark',
  preference: 'light' as 'light' | 'dark' | 'system',
  themeId: 'violet',
  themeIds: ['violet', 'ocean', 'emerald'],
  locked: false,
  toggle: vi.fn(),
  set: vi.fn(),
  setPreference: vi.fn(),
  setTheme: vi.fn(),
};
vi.mock('../../../../ColorModeContext', () => ({ useColorMode: () => colorState }));

const studioState = { mode: 'USER', setMode: vi.fn() };
vi.mock('../../../../StudioModeContext', () => ({ useStudioMode: () => studioState }));

let flagValue = false;
// Every flag reads `flagValue`: one at a time, and as the list the menu reads.
const MENU_FLAG_KEYS = ['pod_plans_section', 'leaderboard', 'membership', 'gift_cards', 'tour_guide', 'is_product_visible'];
vi.mock('../../../../hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => flagValue,
  usePublicFeatureFlags: () => MENU_FLAG_KEYS.map((key) => ({ key, enabled: flagValue })),
}));

// The menu fetches the Auto Pod counts as it mounts, and `useQuery` needs a
// client in context even when it is skipped — so without this the panel throws
// before it renders anything. The counts themselves belong to the role
// switcher's own tests.
vi.mock('../../../../hooks/useAutoPodCounts', () => ({
  useAutoPodCounts: () => ({ counts: null, reload: vi.fn() }),
}));

// The Chats tile's unread badge reads an Apollo query; the count itself is
// owned by useChatUnreadTotal's own tests.
vi.mock('../../../chat-state/useChatUnreadTotal', () => ({ useChatUnreadTotal: () => 0 }));

// The role switcher reads whether the email is verified from the user info
// cache (useStudioEmailGate).
const userInfo = { me: { is_email_verified: true as boolean | null } };
vi.mock('../../../../user-info/useUserInfo', () => ({ useUserInfo: () => userInfo }));

// Stub the heavy consumer layout (fires ads/branding queries) — it is covered
// by its own tests; here we only need a marker to assert it mounts.
vi.mock('../UserModeContent', () => ({
  default: ({ flags, mode }: { flags: { pod_plans_section?: boolean }; mode: string }) => (
    <div data-testid="user-mode-content">
      pod-plans:{String(flags.pod_plans_section)} mode:{mode}
    </div>
  ),
}));

vi.stubGlobal('__APP_VERSION__', '9.9.9');

const policies = [
  { id: 'p1', slug: 'privacy', title: 'Privacy Policy' },
  { id: 'p2', slug: 'terms', title: 'Terms of Service' },
];

function renderPanel(props: Partial<Parameters<typeof MenuPanel>[0]> = {}) {
  const merged = {
    onClose: vi.fn(),
    me: { roles: [] },
    publicPolicies: [],
    policiesOpen: false,
    setPoliciesOpen: vi.fn(),
    onLogout: vi.fn(),
    ...props,
  };
  render(
    <MemoryRouter>
      <ConfirmProvider>
        <MenuPanel {...merged} />
      </ConfirmProvider>
    </MemoryRouter>
  );
  return merged;
}

/** Opens one of the collapsed section cards. */
const expand = (id: string) => fireEvent.click(screen.getByTestId(`sidebar-section-${id}-toggle`));

describe('MenuPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    colorState.mode = 'light';
    colorState.preference = 'light';
    colorState.themeId = 'violet';
    colorState.locked = false;
    studioState.mode = 'USER';
    flagValue = false;
    userInfo.me.is_email_verified = true;
  });

  it('shows the body skeleton instead of the user content while the account loads', () => {
    renderPanel({ loading: true });
    expect(screen.queryByTestId('user-mode-content')).not.toBeInTheDocument();
  });

  it('runs the top bar only while refreshing over content already on screen', () => {
    renderPanel({ refreshing: true });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByTestId('user-mode-content')).toBeInTheDocument();
  });

  it('mounts the user content in USER mode', () => {
    renderPanel();
    expect(screen.getByTestId('user-mode-content')).toHaveTextContent('pod-plans:false');
    expect(screen.getByTestId('user-mode-content')).toHaveTextContent('mode:USER');
    // No switch-role affordance for a role-less user.
    expand('account');
    expect(screen.queryByText('Switch role')).not.toBeInTheDocument();
  });

  it('passes the pod_plans feature flag down to the content', () => {
    flagValue = true;
    renderPanel();
    expect(screen.getByTestId('user-mode-content')).toHaveTextContent('pod-plans:true');
  });

  it('closes when the header close button is clicked', () => {
    const { onClose } = renderPanel();
    fireEvent.click(screen.getByTestId('CloseIcon').closest('button')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders the studio label as the title when in a non-USER effective mode', () => {
    studioState.mode = 'HOST';
    renderPanel({ me: { roles: ['HOST'] } });
    // The switch row, inside Account, names the studio in effect under it.
    expand('account');
    expect(screen.getByTestId('sidebar-switch-role')).toHaveTextContent('Host Studio');
  });

  it('shows the switch-role button when more than one mode is available', () => {
    studioState.mode = 'HOST';
    renderPanel({ me: { roles: ['HOST', 'VENUE_OWNER'] } });
    // Named in the Account subtitle while collapsed, and a row once open.
    expect(screen.getByTestId('sidebar-section-account-subtitle')).toHaveTextContent(/Switch role/);
    expand('account');
    expect(screen.getByText('Switch role')).toBeInTheDocument();
    // secondary text shows the current effective mode label
    expect(screen.getAllByText('Host Studio').length).toBeGreaterThan(0);
  });

  it('opens the switch dialog and selecting a mode sets mode and navigates', () => {
    studioState.mode = 'HOST';
    renderPanel({ me: { roles: ['HOST', 'VENUE_OWNER'] } });
    expand('account');
    fireEvent.click(screen.getByText('Switch role'));
    // Dialog title appears
    expect(screen.getByRole('heading', { name: 'Switch role' })).toBeInTheDocument();
    // Picking the Venue Studio bubble only stages the choice.
    fireEvent.click(screen.getByRole('button', { name: 'Venue Studio' }));
    expect(studioState.setMode).not.toHaveBeenCalled();
    // Confirming is what actually switches.
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Venue Studio' }));
    expect(studioState.setMode).toHaveBeenCalledWith('VENUE');
    // It lands on the role's Studio page — every Venue option, with the role
    // switcher at its top. Leaving the menu pushes over it, so Back returns
    // to the menu.
    expect(mockNavigate).toHaveBeenCalledWith('/venues/options');
  });

  it('will not switch into Venue on an unverified email, and offers to verify it instead', () => {
    userInfo.me.is_email_verified = false;
    studioState.mode = 'USER';
    renderPanel({ me: { roles: ['VENUE_OWNER'] } });
    expand('account');
    fireEvent.click(screen.getByText('Switch role'));
    fireEvent.click(screen.getByRole('button', { name: 'Venue Studio' }));
    expect(screen.getByTestId('studio-switch-email-gate')).toHaveTextContent('Verify your email first');
    expect(screen.queryByRole('button', { name: 'Switch to Venue Studio' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(studioState.setMode).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/profile?verifyEmail=1');
    expect(mockNavigate).not.toHaveBeenCalledWith('/venues/options');
  });

  it('keeps User mode open on an unverified email: switching back to it is not gated', () => {
    userInfo.me.is_email_verified = false;
    studioState.mode = 'HOST';
    renderPanel({ me: { roles: ['HOST'] } });
    expand('account');
    fireEvent.click(screen.getByText('Switch role'));
    // The remembered Host mode is itself shut, so the dialog says so as it opens.
    expect(screen.getByTestId('studio-switch-email-gate')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'User' }));
    expect(screen.queryByTestId('studio-switch-email-gate')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to User' }));
    expect(studioState.setMode).toHaveBeenCalledWith('USER');
  });

  it('falls a persisted mode the user no longer qualifies for back to USER', () => {
    studioState.mode = 'VENUE';
    renderPanel({ me: { roles: [] } });
    expect(screen.getByTestId('user-mode-content')).toHaveTextContent('mode:USER');
    expand('account');
    expect(screen.queryByText('Switch role')).not.toBeInTheDocument();
  });

  it('keeps the mode out of Account and offers it in Appearance, above Log out', () => {
    renderPanel();
    expand('account');
    expect(screen.queryByRole('switch', { name: 'Toggle dark mode' })).not.toBeInTheDocument();
    const appearance = screen.getByTestId('sidebar-appearance');
    expect(appearance.compareDocumentPosition(screen.getByTestId('sidebar-logout')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('appearance-mode-light')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('appearance-mode-system'));
    expect(colorState.setPreference).toHaveBeenCalledWith('system');
  });

  it('lists the offered colour themes and switches to the one tapped', () => {
    renderPanel();
    expect(screen.getByRole('radio', { name: 'Violet' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    fireEvent.click(screen.getByRole('radio', { name: 'Ocean' }));
    expect(colorState.setTheme).toHaveBeenCalledWith('ocean');
    expect(screen.queryByTestId('appearance-theme-reset')).not.toBeInTheDocument();
  });

  it('offers a way back to the default theme once another is chosen', () => {
    colorState.themeId = 'emerald';
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to Violet' }));
    expect(colorState.setTheme).toHaveBeenCalledWith('violet');
  });

  it('greys the mode out and says why while a festive look pins it', () => {
    colorState.locked = true;
    colorState.mode = 'dark';
    renderPanel();
    expect(screen.getByTestId('appearance-mode-dark')).toBeDisabled();
    expect(screen.getByText('A festive look sets the mode right now.')).toBeInTheDocument();
  });

  it('renders the policies section only when policies exist', () => {
    renderPanel({ publicPolicies: policies });
    expect(screen.getByTestId('sidebar-section-support-subtitle')).toHaveTextContent('Help, FAQs, Learnings, Policies');
    expand('support');
    expect(screen.getByText('Policies')).toBeInTheDocument();
  });

  it('omits the policies section when there are no policies', () => {
    renderPanel({ publicPolicies: [] });
    expect(screen.getByTestId('sidebar-section-support-subtitle')).toHaveTextContent(/^Help, FAQs, Learnings$/);
    expand('support');
    expect(screen.queryByText('Policies')).not.toBeInTheDocument();
  });

  it('opens a section card on click, announcing it, and navigates from its rows', () => {
    renderPanel();
    const toggle = screen.getByTestId('sidebar-section-explore-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('sidebar-item-ideas')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Explore & Community' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('sidebar-item-ideas'));
    expect(mockNavigate).toHaveBeenCalledWith('/pod-ideas');
  });

  it('lists every flag-gated row once the flags are on', () => {
    flagValue = true;
    renderPanel();
    expect(screen.getByTestId('sidebar-section-shopping-subtitle')).toHaveTextContent(
      'Pod Shop, Cart, Food, My Product Order History, Address Book, My Rented Items'
    );
    expect(screen.getByTestId('sidebar-section-loyalty-subtitle')).toHaveTextContent(
      'Duncit Coin, Gift Cards, Refer & Earn'
    );
    expand('loyalty');
    fireEvent.click(screen.getByTestId('sidebar-item-duncit-coin'));
    expect(mockNavigate).toHaveBeenCalledWith('/duncit-coin');
    expand('work');
    expect(screen.getByTestId('sidebar-item-membership')).toHaveTextContent('Coming soon');
    fireEvent.click(screen.getByTestId('sidebar-item-membership'));
    expect(mockNavigate).toHaveBeenCalledWith('/membership');
  });

  it('fires onLogout from the footer button', () => {
    const { onLogout } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/App version 9\.9\.9/)).toBeInTheDocument();
  });
});
