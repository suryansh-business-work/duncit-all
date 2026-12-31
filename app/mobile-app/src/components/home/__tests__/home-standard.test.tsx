import { act, fireEvent, renderHook, screen, within } from '@testing-library/react-native';

import { HomeHero } from '@/components/AppHeader/HomeHero';
import { HappeningNearbySection } from '@/components/home/HappeningNearbySection';
import { HomeAccountRows } from '@/components/home/HomeAccountRows';
import { HomePromoCards } from '@/components/home/HomePromoCards';
import { SuperCategoryTabs } from '@/components/SuperCategoryTabs';
import { useBranding } from '@/hooks/useBranding';
import { useHomeScrollTop } from '@/hooks/useHomeScrollTop';
import { useLocations } from '@/hooks/useLocations';
import { useMe } from '@/hooks/useMe';
import { useSuperCategories } from '@/hooks/useSuperCategories';
import { fallbackT } from '@/i18n/fallback';
import { useHomeStore } from '@/stores/home.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/useBranding');
// The tiles' pictures come from the separate colour-theme request; each test sets it.
const mockAppearance: { current?: { home_discover_card_image_url?: string | null } } = {};
jest.mock('@/hooks/useBrandingAppearance', () => ({
  useBrandingAppearance: () => mockAppearance.current,
}));
jest.mock('@/hooks/useLocations');
jest.mock('@/hooks/useMe');
jest.mock('@/hooks/useSuperCategories');
// The header actions have their own suites; here they only have to be there.
jest.mock('@/components/notifications', () => ({
  NotificationsBell: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="bell-stub">bell</Text>;
  },
}));
jest.mock('@/components/AccountButton', () => ({
  AccountButton: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="avatar-stub">avatar</Text>;
  },
}));
jest.mock('@/components/status/StatusRail', () => ({
  StatusRail: ({ userName }: { userName: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="status-rail">{userName}</Text>;
  },
}));

const t = fallbackT;
const branding = jest.mocked(useBranding);
const locations = jest.mocked(useLocations);
const me = jest.mocked(useMe);
const superCats = jest.mocked(useSuperCategories);

const brandingWith = (fields: Record<string, string>) =>
  branding.mockReturnValue({ data: { branding: fields } } as unknown as ReturnType<
    typeof useBranding
  >);
const locationsWith = (over: Partial<ReturnType<typeof useLocations>>) =>
  locations.mockReturnValue({
    locations: [],
    selectedId: '',
    zoneName: '',
    cityLabel: '',
    ...over,
  } as unknown as ReturnType<typeof useLocations>);

beforeEach(() => {
  mockNavigate.mockReset();
  brandingWith({});
  locationsWith({});
  me.mockReturnValue({ data: { me: null } } as unknown as ReturnType<typeof useMe>);
});

describe('HomePromoCards', () => {
  const sourceOf = (testID: string) =>
    within(screen.getByTestId(testID))
      .UNSAFE_getAllByProps({ accessibilityRole: 'image' })
      .map((node) => node.props.source)
      .find(Boolean);

  it('leads to the map, to pod creation for a host, and to the Earn hub', () => {
    const onCreatePod = jest.fn();
    const onOpenEarn = jest.fn();
    renderWithProviders(
      <HomePromoCards isHost onCreatePod={onCreatePod} onOpenEarn={onOpenEarn} />,
    );
    expect(screen.getByRole('heading', { name: t('mweb.home.doMore') })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: t('discoverNearby.entryTitle') }));
    expect(mockNavigate).toHaveBeenCalledWith('DiscoverNearby');
    fireEvent.press(screen.getByRole('button', { name: t('mweb.home.hostCtaTitle') }));
    expect(onCreatePod).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: t('mweb.meta.earn.title') }));
    expect(onOpenEarn).toHaveBeenCalledTimes(1);
  });

  it('invites everyone else to become a host, through the Earn hub', () => {
    const onOpenEarn = jest.fn();
    renderWithProviders(
      <HomePromoCards isHost={false} onCreatePod={jest.fn()} onOpenEarn={onOpenEarn} />,
    );
    fireEvent.press(screen.getByRole('button', { name: t('mweb.home.becomeHostCtaTitle') }));
    expect(onOpenEarn).toHaveBeenCalledTimes(1);
  });

  it("draws the admin's picture, trimmed, and the app's own when it is blank or not loaded", () => {
    mockAppearance.current = {
      home_discover_card_image_url: ' https://ik.imagekit.io/d/map.webp ',
    };
    const props = { isHost: true, onCreatePod: jest.fn(), onOpenEarn: jest.fn() };
    const { unmount } = renderWithProviders(<HomePromoCards {...props} />);
    expect(sourceOf('discover-nearby-open')).toEqual({ uri: 'https://ik.imagekit.io/d/map.webp' });
    unmount();
    mockAppearance.current = { home_discover_card_image_url: '  ' };
    const blank = renderWithProviders(<HomePromoCards {...props} />);
    expect(sourceOf('discover-nearby-open')).not.toHaveProperty('uri', '');
    blank.unmount();
    mockAppearance.current = undefined;
    renderWithProviders(<HomePromoCards {...props} />);
    expect(sourceOf('host-cta-button')).toBeTruthy();
  });
});

describe('HappeningNearbySection', () => {
  it('is gone, title included, with no pod nearby', () => {
    renderWithProviders(
      <HappeningNearbySection
        pods={[]}
        totalCount={0}
        filtered={false}
        onSeeAll={jest.fn()}
        onOpenPod={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('happening-nearby-header')).toBeNull();
  });
});

describe('HomeHero', () => {
  it('shows the place, the bell and the avatar in one row with the tagline under it, and no logo', () => {
    brandingWith({
      app_name: 'Duncit',
      home_header_tagline: 'Digitally Uniting Community In Town',
    });
    locationsWith({ selectedId: 'lko', cityLabel: 'Lucknow', zoneName: 'Gomti Nagar' });
    const onOpenLocation = jest.fn();
    renderWithProviders(<HomeHero onOpenLocation={onOpenLocation} />);
    expect(screen.getByRole('heading', { name: 'Digitally Uniting Community In Town' })).toBe(
      screen.getByTestId('home-hero-tagline'),
    );
    expect(screen.queryByText('Duncit')).toBeNull();
    expect(screen.getByText('Lucknow · Gomti Nagar')).toBeOnTheScreen();
    expect(screen.getByTestId('bell-stub')).toBeOnTheScreen();
    expect(screen.getByTestId('avatar-stub')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('header-location'));
    expect(onOpenLocation).toHaveBeenCalledTimes(1);
  });

  it('draws no logo even when Branding sets one, and no headline without a tagline', () => {
    brandingWith({ app_name: 'Duncit', mobile_logo_url: 'https://ik.imagekit.io/d/logo.png' });
    renderWithProviders(<HomeHero onOpenLocation={jest.fn()} />);
    expect(screen.queryByTestId('home-hero-tagline')).toBeNull();
    expect(screen.queryByText('Duncit')).toBeNull();
  });

  it('draws no headline before branding has loaded', () => {
    branding.mockReturnValue({ data: undefined } as unknown as ReturnType<typeof useBranding>);
    renderWithProviders(<HomeHero onOpenLocation={jest.fn()} />);
    expect(screen.queryByTestId('home-hero-tagline')).toBeNull();
  });
});

describe('SuperCategoryTabs', () => {
  it('leads each segment with an icon: the paw for pets, people otherwise, or the admin icon', () => {
    const select = jest.fn();
    superCats.mockReturnValue({
      superCats: [
        { id: '1', slug: 'for-you', name: 'For You', icon: '' },
        { id: '2', slug: 'for-your-pet', name: 'For Your Pet', icon: '' },
        { id: '3', slug: 'kids', name: 'Kids', icon: 'K' },
      ],
      selectedSlug: 'for-you',
      select,
      isLoading: false,
    } as unknown as ReturnType<typeof useSuperCategories>);
    renderWithProviders(<SuperCategoryTabs />);
    expect(screen.UNSAFE_getByProps({ testID: 'super-cat-for-you-icon' }).props.name).toBe(
      'groups',
    );
    expect(screen.UNSAFE_getByProps({ testID: 'super-cat-for-your-pet-icon' }).props.name).toBe(
      'pets',
    );
    expect(screen.queryByTestId('super-cat-kids-icon')).toBeNull();
    fireEvent.press(screen.getByTestId('super-cat-for-your-pet'));
    expect(select).toHaveBeenCalledWith('for-your-pet');
  });

  it('is the names alone on Home, saying which one you are in', () => {
    const select = jest.fn();
    superCats.mockReturnValue({
      superCats: [
        { id: '1', slug: 'for-you', name: 'For You', icon: '' },
        { id: '2', slug: 'for-your-pet', name: 'For Your Pet', icon: '' },
      ],
      selectedSlug: 'for-you',
      select,
      isLoading: false,
    } as unknown as ReturnType<typeof useSuperCategories>);
    renderWithProviders(<SuperCategoryTabs large />);
    expect(screen.getByRole('tab', { name: 'For You' }).props['aria-selected']).toBe(true);
    expect(screen.getByRole('tab', { name: 'For Your Pet' }).props['aria-selected']).toBe(false);
    expect(screen.UNSAFE_queryByProps({ testID: 'super-cat-for-you-icon' })).toBeNull();
    fireEvent.press(screen.getByTestId('super-cat-for-your-pet'));
    expect(select).toHaveBeenCalledWith('for-your-pet');
  });
});

describe('HomeAccountRows', () => {
  it('names the member on their story and opens Profile to verify an unverified email', () => {
    me.mockReturnValue({
      data: { me: { first_name: 'Riya', email: 'riya@example.com', is_email_verified: false } },
    } as unknown as ReturnType<typeof useMe>);
    renderWithProviders(<HomeAccountRows />);
    expect(screen.getByTestId('status-rail')).toHaveTextContent('Riya');
    fireEvent.press(screen.getByTestId('verify-email-banner'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { verifyEmail: true });
  });

  it('falls back to the full name, then to "You"', () => {
    me.mockReturnValue({
      data: { me: { full_name: 'Riya Sen', is_email_verified: true } },
    } as unknown as ReturnType<typeof useMe>);
    const { rerender } = renderWithProviders(<HomeAccountRows />);
    expect(screen.getByTestId('status-rail')).toHaveTextContent('Riya Sen');
    me.mockReturnValue({ data: undefined } as unknown as ReturnType<typeof useMe>);
    rerender(<HomeAccountRows />);
    expect(screen.getByTestId('status-rail')).toHaveTextContent('You');
  });
});

describe('useHomeScrollTop', () => {
  it('scrolls the feed back to the top each time the logo asks, never on first mount', () => {
    const scrollTo = jest.fn();
    useHomeStore.setState({ scrollTopNonce: 0 });
    const { result } = renderHook(() => useHomeScrollTop());
    Object.assign(result.current, { current: { scrollTo } });
    expect(scrollTo).not.toHaveBeenCalled();
    act(() => useHomeStore.getState().requestScrollTop());
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
  });
});
