import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, renderHook, screen } from '@testing-library/react-native';

import { HomeHero } from '@/components/AppHeader/HomeHero';
import { DiscoverNearbyCard } from '@/components/home/DiscoverNearbyCard';
import { HappeningNearbySection } from '@/components/home/HappeningNearbySection';
import { HomeAccountRows } from '@/components/home/HomeAccountRows';
import { HomePromoCards } from '@/components/home/HomePromoCards';
import { HostCtaBanner } from '@/components/home/HostCtaBanner';
import { NearbyRadarArt } from '@/components/home/NearbyRadarArt';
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
// The Discover card's map comes from the separate colour-theme request; each test sets it.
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
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('HostCtaBanner', () => {
  it('asks a host to create a pod, "pod" in the accent, with the admin picture', () => {
    const onCreatePod = jest.fn();
    renderWithProviders(
      <HostCtaBanner
        isHost
        imageUrl=" https://ik.imagekit.io/d/host.png "
        onCreatePod={onCreatePod}
        onBecomeHost={jest.fn()}
      />,
    );
    expect(screen.getByRole('heading')).toHaveTextContent(
      `${t('mweb.home.hostCtaLead')} ${t('mweb.home.hostCtaAccent')}`,
    );
    expect(screen.getByText(t('mweb.home.hostCtaSubtitle'))).toBeOnTheScreen();
    expect(screen.getByTestId('host-cta-image', { includeHiddenElements: true })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: t('mweb.home.hostCtaButton') }));
    expect(onCreatePod).toHaveBeenCalledTimes(1);
  });

  it('invites everyone else to become a host, the text taking the card without a picture', () => {
    const onBecomeHost = jest.fn();
    renderWithProviders(
      <HostCtaBanner
        isHost={false}
        imageUrl="  "
        onCreatePod={jest.fn()}
        onBecomeHost={onBecomeHost}
      />,
    );
    expect(
      screen.getByRole('heading', { name: t('mweb.home.becomeHostCtaTitle') }),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('mweb.home.becomeHostCtaSubtitle'))).toBeOnTheScreen();
    expect(screen.queryByTestId('host-cta-image', { includeHiddenElements: true })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: t('mweb.home.becomeHostCtaButton') }));
    expect(onBecomeHost).toHaveBeenCalledTimes(1);
  });
});

describe('DiscoverNearbyCard', () => {
  it('says where you are and opens the map from "See on Map"', () => {
    locationsWith({ zoneName: 'Gomti Nagar', cityLabel: 'Lucknow' });
    const onPress = jest.fn();
    renderWithProviders(<DiscoverNearbyCard onPress={onPress} />);
    expect(screen.getByRole('heading', { name: t('discoverNearby.entryTitle') })).toBeOnTheScreen();
    expect(screen.getByTestId('discover-nearby-where')).toHaveTextContent('Gomti Nagar, Lucknow', {
      exact: false,
    });
    expect(
      screen.getByTestId('nearby-radar-art', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: t('discoverNearby.seeOnMap') }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('leaves the place line out before a city is picked', () => {
    renderWithProviders(<DiscoverNearbyCard onPress={jest.fn()} />);
    expect(screen.queryByTestId('discover-nearby-where')).toBeNull();
  });

  it("draws the admin's map behind the radar, trimmed, and none when it is blank or not loaded", () => {
    mockAppearance.current = {
      home_discover_card_image_url: ' https://ik.imagekit.io/d/map.webp ',
    };
    const { unmount } = renderWithProviders(<DiscoverNearbyCard onPress={jest.fn()} />);
    const map = screen.getByTestId('nearby-radar-map', { includeHiddenElements: true });
    expect(map.props.source).toEqual({ uri: 'https://ik.imagekit.io/d/map.webp' });
    // Inside the art (aria-hidden), so it is never announced; the card's words say what it is.
    expect(
      screen.getByTestId('nearby-radar-art', { includeHiddenElements: true }),
    ).toContainElement(map);
    unmount();
    mockAppearance.current = { home_discover_card_image_url: '  ' };
    const blank = renderWithProviders(<DiscoverNearbyCard onPress={jest.fn()} />);
    expect(screen.queryByTestId('nearby-radar-map', { includeHiddenElements: true })).toBeNull();
    blank.unmount();
    mockAppearance.current = undefined;
    renderWithProviders(<DiscoverNearbyCard onPress={jest.fn()} />);
    expect(screen.queryByTestId('nearby-radar-map', { includeHiddenElements: true })).toBeNull();
  });
});

describe('NearbyRadarArt', () => {
  it('keeps the pulse still when the device asks for less motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithProviders(<NearbyRadarArt />);
    await act(async () => {});
    expect(
      screen.getByTestId('nearby-radar-pulse', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });
});

describe('HomePromoCards', () => {
  it('puts the host card and the Discover card together, the Discover pill opening the map', () => {
    const onCreatePod = jest.fn();
    renderWithProviders(
      <HomePromoCards isHost onCreatePod={onCreatePod} onBecomeHost={jest.fn()} />,
    );
    expect(screen.getByTestId('host-cta-banner')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: t('discoverNearby.seeOnMap') }));
    expect(mockNavigate).toHaveBeenCalledWith('DiscoverNearby');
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
  it('shows the tagline as a large headline, with no logo or name, over the selected city photo, with the bell, avatar and city pill', () => {
    brandingWith({
      app_name: 'Duncit',
      home_header_tagline: 'Digitally Uniting Community In Town',
    });
    locationsWith({
      selectedId: 'lko',
      cityLabel: 'Lucknow',
      locations: [{ id: 'lko', location_image: 'https://ik.imagekit.io/d/lucknow.jpg' }] as never,
    });
    const onOpenLocation = jest.fn();
    renderWithProviders(<HomeHero onOpenLocation={onOpenLocation} />);
    expect(screen.getByRole('heading', { name: 'Digitally Uniting Community In Town' })).toBe(
      screen.getByTestId('home-hero-tagline'),
    );
    expect(screen.queryByText('Duncit')).toBeNull();
    expect(
      screen.getByTestId('home-hero-photo', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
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
    expect(screen.queryByTestId('home-hero-photo', { includeHiddenElements: true })).toBeNull();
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
