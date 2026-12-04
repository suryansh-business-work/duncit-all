import { fireEvent, screen } from '@testing-library/react-native';

import { AppHeader } from '@/components/AppHeader';
import { useCartStore, type CartLine } from '@/stores/cart.store';
import { useFeatureFlagsStore } from '@/stores/feature-flags.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate }),
}));
const mockUseMe = jest.fn();
jest.mock('@/hooks/useMe', () => ({ useMe: () => mockUseMe() }));
jest.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ data: { branding: { home_header_tagline: 'It All Starts Here!' } } }),
}));
jest.mock('@/hooks/useLocations', () => ({
  useLocations: () => ({ cityLabel: 'Mumbai', countryCode: 'IN', locations: [], selectedId: '' }),
}));

// Children are unit-tested on their own; here we just assert composition.
jest.mock('@/components/LocationDialog', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    LocationDialog: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
      open ? <V testID="location-dialog" onTouchEnd={onClose} /> : null,
  };
});
jest.mock('@/components/LogoutButton', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { LogoutButton: () => <V testID="logout-button" /> };
});
jest.mock('@/components/AccountButton', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AccountButton: () => <V testID="account-button" /> };
});

/** The cart moved to the bottom bar; seeded to prove the header stays clear of it. */
const seedCart = (quantity: number) => {
  const line: CartLine = {
    pod_id: 'p1',
    pod_title: 'Sunset Jam',
    club_slug: 'club-one',
    product_id: 'a',
    variant_id: '',
    variant_label: '',
    product_name: 'Alpha Tee',
    image_url: '',
    unit_cost: 100,
    quantity,
    max_quantity: 10,
  };
  useCartStore.setState({ lines: [line], hydrated: true });
};

/** The cart entry point and the studio badge both ride on the product system
 * flag, so the flag set is seeded the way the cart lines are. */
const seedProducts = (enabled: boolean) =>
  useFeatureFlagsStore.setState({
    data: { publicFeatureFlags: [{ key: 'is_product_visible', enabled }] },
  });

beforeEach(() => {
  jest.clearAllMocks();
  useStudioModeStore.setState({ mode: 'USER' });
  useCartStore.setState({ lines: [], hydrated: true });
  seedProducts(true);
  mockUseMe.mockReturnValue({ data: { me: { roles: ['HOST'] } } });
});

describe('AppHeader', () => {
  it('renders the account avatar and no studio badge or greeting in User mode off Home', () => {
    renderWithProviders(<AppHeader />);
    expect(screen.getByTestId('app-header')).toBeOnTheScreen();
    expect(screen.getByTestId('account-button')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-greeting-title')).toBeNull();
    expect(screen.queryByTestId('logout-button')).toBeNull();
    expect(screen.queryByTestId('header-studio-badge')).toBeNull();
  });

  it('leads Home with the brand hero: no greeting, no header search (Home has its own search bar), and the city pill opens the picker', () => {
    renderWithProviders(<AppHeader home />);
    expect(screen.getByTestId('home-hero')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-greeting-title')).toBeNull();
    expect(screen.queryByTestId('header-search')).toBeNull();
    fireEvent.press(screen.getByTestId('header-location'));
    expect(screen.getByTestId('location-dialog')).toBeOnTheScreen();
    fireEvent(screen.getByTestId('location-dialog'), 'touchEnd');
    expect(screen.queryByTestId('location-dialog')).toBeNull();
  });

  it('shows the tappable location in User mode and opens the picker on press', () => {
    renderWithProviders(<AppHeader />);
    expect(screen.getByTestId('header-location')).toBeOnTheScreen();
    expect(screen.queryByTestId('location-dialog')).toBeNull();
    fireEvent.press(screen.getByTestId('header-location'));
    expect(screen.getByTestId('location-dialog')).toBeOnTheScreen();
  });

  it('closes the location picker when it is dismissed', () => {
    renderWithProviders(<AppHeader />);
    fireEvent.press(screen.getByTestId('header-location'));
    fireEvent(screen.getByTestId('location-dialog'), 'touchEnd');
    expect(screen.queryByTestId('location-dialog')).toBeNull();
  });

  it('shows the studio badge in its own words, and it opens that Studio — the screen the menu’s Studio entry opens', () => {
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader />);
    const badge = screen.getByTestId('header-studio-badge');
    // The icon's glyph sits before the words, so the match is a part of the text.
    expect(badge).toHaveTextContent('Host Studio', { exact: false });
    fireEvent.press(badge);
    expect(mockNavigate).toHaveBeenCalledWith('HostOptions');
    // Roles are switched on the Studio screen or from the menu, not from the header.
    expect(screen.queryByTestId('studio-switch-backdrop')).toBeNull();
    expect(useStudioModeStore.getState().mode).toBe('HOST');
  });

  it('falls back to a plain logout button in minimal (survey) mode', () => {
    renderWithProviders(<AppHeader minimal />);
    expect(screen.getByTestId('logout-button')).toBeOnTheScreen();
    expect(screen.queryByTestId('account-button')).toBeNull();
  });

  it('shows the greeting title but no location row in minimal mode', () => {
    renderWithProviders(<AppHeader minimal />);
    expect(screen.getByTestId('header-greeting-title')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-location')).toBeNull();
  });

  it('opens the Search screen when the search icon is tapped', () => {
    renderWithProviders(<AppHeader />);
    fireEvent.press(screen.getByTestId('header-search'));
    expect(mockNavigate).toHaveBeenCalledWith('Search');
  });

  it('hides the search icon in minimal mode', () => {
    renderWithProviders(<AppHeader minimal />);
    expect(screen.queryByTestId('header-search')).toBeNull();
    expect(screen.queryByTestId('header-studio-search')).toBeNull();
  });

  it('keeps pod search, not Studio search, in User mode', () => {
    renderWithProviders(<AppHeader />);
    expect(screen.getByTestId('header-search')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-studio-search')).toBeNull();
  });

  it("searches the Studio in a studio mode: that studio's Options with its search focused", () => {
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader />);
    const search = screen.getByTestId('header-studio-search');
    expect(search).toHaveProp('aria-label', 'Search every studio’s options');
    fireEvent.press(search);
    expect(mockNavigate).toHaveBeenCalledWith('HostOptions', { search: '1' });
  });

  it('offers no Studio search on the minimal survey header, whatever studio is remembered', () => {
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader minimal />);
    expect(screen.queryByTestId('header-studio-search')).toBeNull();
  });

  it('swaps pod search for Studio search but keeps the location switcher in a studio mode', () => {
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader />);
    expect(screen.queryByTestId('header-search')).toBeNull();
    expect(screen.getByTestId('header-studio-search')).toBeOnTheScreen();
    expect(screen.getByTestId('header-studio-badge')).toBeOnTheScreen();
    expect(screen.getByTestId('header-location')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('header-location'));
    expect(screen.getByTestId('location-dialog')).toBeOnTheScreen();
  });

  it('no longer carries the cart even with items — it is a bottom-bar destination now', () => {
    seedCart(3);
    renderWithProviders(<AppHeader />);
    expect(screen.queryByTestId('header-cart')).toBeNull();
    expect(screen.queryByTestId('header-cart-count')).toBeNull();
  });

  it('shows no cart entry point while the cart is empty', () => {
    renderWithProviders(<AppHeader />);
    expect(screen.queryByTestId('header-cart')).toBeNull();
  });

  it('carries no cart in a studio mode either, nor a greeting even on Home', () => {
    seedCart(2);
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader home />);
    expect(screen.getByTestId('header-studio-badge')).toBeOnTheScreen();
    expect(screen.queryByTestId('header-cart')).toBeNull();
    expect(screen.queryByTestId('header-greeting-title')).toBeNull();
  });

  it('hides the cart entry point in minimal (survey) mode', () => {
    seedCart(2);
    renderWithProviders(<AppHeader minimal />);
    expect(screen.queryByTestId('header-cart')).toBeNull();
  });

  it('treats a missing user as no roles, so any persisted studio falls back to User', () => {
    mockUseMe.mockReturnValue({ data: undefined });
    useStudioModeStore.setState({ mode: 'HOST' });
    renderWithProviders(<AppHeader />);
    expect(screen.queryByTestId('header-studio-badge')).toBeNull();
  });
});
