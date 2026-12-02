import { Image } from 'expo-image';
import { Text, XStack, YStack } from 'tamagui';

import { AccountButton } from '@/components/AccountButton';
import { NotificationsBell } from '@/components/notifications';
import { CityPhotoHeader, UI_SPACE } from '@/components/ui-standard';
import { useBranding } from '@/hooks/useBranding';
import { useLocations } from '@/hooks/useLocations';
import { TourAnchor } from '@/tours/TourAnchor';

import { HeaderLocationRow } from './HeaderLocationRow';

/** The wordmark's box: the admin's logo is fitted inside it, left-aligned. */
const LOGO_WIDTH = 160;
const LOGO_HEIGHT = 36;

/**
 * The Home header of the redesign: over the selected city's photo, the brand
 * (Admin › Branding's mobile logo, else the app name) with the admin tagline
 * under it, the bell and the avatar on the right, and the city pill below.
 * Search lives in Home's own search bar, so the header carries no search
 * button here. mWeb twin: HeaderBrand + the Home hero.
 */
export function HomeHero({ onOpenLocation }: Readonly<{ onOpenLocation: () => void }>) {
  const branding = useBranding().data?.branding;
  const { locations, selectedId } = useLocations();
  const photo = locations.find((location) => location.id === selectedId)?.location_image;
  const logo = branding?.mobile_logo_url?.trim();
  const appName = branding?.app_name?.trim();
  const tagline = branding?.home_header_tagline?.trim();

  return (
    <CityPhotoHeader testID="home-hero" photo={photo}>
      <XStack alignItems="flex-start" justifyContent="space-between" gap={UI_SPACE.inner}>
        <YStack flex={1} minWidth={0} gap={6}>
          {logo ? (
            <Image
              testID="home-hero-logo"
              source={{ uri: logo }}
              accessibilityLabel={appName}
              contentFit="contain"
              contentPosition="left"
              style={{ width: LOGO_WIDTH, height: LOGO_HEIGHT }}
            />
          ) : appName ? (
            <Text
              testID="home-hero-brand"
              role="heading"
              fontSize={34}
              lineHeight={38}
              fontWeight="700"
              letterSpacing={-1}
              color="$color"
            >
              {appName}
            </Text>
          ) : null}
          {tagline ? (
            <Text testID="home-hero-tagline" fontSize={14} fontWeight="500" color="$muted">
              {tagline}
            </Text>
          ) : null}
        </YStack>
        <XStack alignItems="center" gap={UI_SPACE.tight}>
          <TourAnchor tour="home" anchor="home-notifications">
            <NotificationsBell />
          </TourAnchor>
          <TourAnchor tour="home" anchor="home-profile">
            <AccountButton />
          </TourAnchor>
        </XStack>
      </XStack>
      <XStack marginTop={14}>
        <HeaderLocationRow onOpen={onOpenLocation} />
      </XStack>
    </CityPhotoHeader>
  );
}
