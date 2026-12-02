import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';

import { AccountButton } from '@/components/AccountButton';
import { LocationDialog } from '@/components/LocationDialog';
import { LogoutButton } from '@/components/LogoutButton';
import { NotificationsBell } from '@/components/notifications';
import { useBranding } from '@/hooks/useBranding';
import { useMe } from '@/hooks/useMe';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useComingSoonCity } from '@/hooks/useComingSoonCity';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { TourAnchor } from '@/tours/TourAnchor';
import { STUDIO_ROUTE, resolveMode } from '@/utils/studio-mode';
import { useProductVisibility } from '@/hooks/useProductVisibility';

import { HeaderGreeting } from './HeaderGreeting';
import { HeaderLeading } from './HeaderLeading';
import { HeaderRoundButton } from './HeaderRoundButton';
import { HomeHero } from './HomeHero';

interface Props {
  /** The pre-onboarding survey header: a logout button and the greeting. */
  minimal?: boolean;
  /** The Home tab: the header greets the user (its search button stays). */
  home?: boolean;
}

/**
 * In-app header. Row one: the location pill on the left (led by the studio
 * pill in a Host/Venue/ecomm studio — the picker is never role-gated), and on
 * the right the round search, bell and account avatar (which
 * opens the account menu) — or, when `minimal`, i.e. the pre-onboarding
 * survey, a plain logout button. Row two, on Home and the survey only: the
 * two-tone greeting.
 */
export function AppHeader({ minimal = false, home = false }: Readonly<Props>) {
  const navigation = useNavigation();
  const { color: ink } = useThemeColors();
  const { t } = useTranslation();
  const me = useMe().data?.me;
  const branding = useBranding().data?.branding;
  const roles = me?.roles ?? [];
  const studioMode = useStudioModeStore((s) => s.mode);
  const { visible: showProducts } = useProductVisibility();
  const effectiveStudio = resolveMode(studioMode, roles, { products: showProducts });
  const [locationOpen, setLocationOpen] = useState(false);
  const isUserStudio = effectiveStudio === 'USER';
  const showSearch = !minimal && isUserStudio;
  // A "Coming soon" Home leads with its waitlist hero — no greeting.
  const comingSoon = useComingSoonCity();
  const showGreeting = minimal || (isUserStudio && home && !comingSoon);
  const openLocation = () => setLocationOpen(true);
  // Read once for a partner and re-read when the dialog opens, so the switch
  // itself never waits on the network to decide where to land.

  // On Home the tour's "home-search" step points at the page's own search
  // pill (HomeSearchRow), so the header button carries no anchor there.
  const searchButton = (
    <HeaderRoundButton
      testID="header-search"
      label={t('mweb.appHeader.searchPods')}
      onPress={() => navigation.navigate('Search')}
    >
      <MaterialIcons name="search" size={22} color={ink} />
    </HeaderRoundButton>
  );

  // The chip opens the Studio it names — the screen the menu's Studio entry opens;
  // roles are switched there (its role chips) or from the menu's Switch role.
  const openStudio = () => {
    if (effectiveStudio !== 'USER') navigation.navigate(STUDIO_ROUTE[effectiveStudio]);
  };
  // In a partner studio the search icon searches the Studio — every studio's
  // options, opened focused — as the Partner console's top-bar search does.
  const studioSearchButton =
    minimal || effectiveStudio === 'USER' ? null : (
      <HeaderRoundButton
        testID="header-studio-search"
        label={t('studioMenu.search.label')}
        onPress={() => navigation.navigate(STUDIO_ROUTE[effectiveStudio], { search: '1' })}
      >
        <MaterialIcons name="search" size={22} color={ink} />
      </HeaderRoundButton>
    );

  // Home's redesigned header: brand + tagline over the city photo (the survey keeps the greeting).
  if (showGreeting && !minimal) {
    return (
      <YStack testID="app-header" backgroundColor="$background">
        <HomeHero onOpenLocation={openLocation} />
        <LocationDialog open={locationOpen} onClose={() => setLocationOpen(false)} />
      </YStack>
    );
  }

  return (
    <YStack
      testID="app-header"
      backgroundColor="$background"
      paddingHorizontal={16}
      paddingTop={8}
      paddingBottom={12}
    >
      <XStack alignItems="center" gap={8}>
        <HeaderLeading
          minimal={minimal}
          studio={effectiveStudio}
          onOpenStudio={openStudio}
          onOpenLocation={openLocation}
        />
        {/* Round actions: Search · Alerts · avatar with online dot. A studio's search searches the Studio. The cart
         * is a bottom-bar destination now, not a header action. */}
        <XStack alignItems="center" gap={8}>
          {showSearch && home ? searchButton : null}
          {showSearch && !home ? (
            <TourAnchor tour="home" anchor="home-search">
              {searchButton}
            </TourAnchor>
          ) : null}
          {studioSearchButton}
          {minimal ? null : (
            <TourAnchor tour="home" anchor="home-notifications">
              <NotificationsBell />
            </TourAnchor>
          )}
          {minimal ? (
            <LogoutButton />
          ) : (
            <TourAnchor tour="home" anchor="home-profile">
              <AccountButton />
            </TourAnchor>
          )}
        </XStack>
      </XStack>
      {showGreeting ? (
        <HeaderGreeting
          tagline={branding?.home_header_tagline}
          firstName={me?.first_name}
          onOpenLocation={minimal ? undefined : openLocation}
        />
      ) : null}
      {minimal ? null : (
        <LocationDialog open={locationOpen} onClose={() => setLocationOpen(false)} />
      )}
    </YStack>
  );
}
