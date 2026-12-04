import { Text, XStack, YStack } from 'tamagui';

import { AccountButton } from '@/components/AccountButton';
import { NotificationsBell } from '@/components/notifications';
import { CityPhotoHeader, UI_SPACE } from '@/components/ui-standard';
import { useBranding } from '@/hooks/useBranding';
import { useLocations } from '@/hooks/useLocations';
import { TourAnchor } from '@/tours/TourAnchor';

import { HeaderLocationRow } from './HeaderLocationRow';

/**
 * The Home header of the redesign: over the selected city's photo, the admin
 * tagline as a large headline (no logo), the bell and the avatar on the right,
 * and the city pill below.
 * Search lives in Home's own search bar, so the header carries no search
 * button here. mWeb twin: HeaderBrand + the Home hero.
 */
export function HomeHero({ onOpenLocation }: Readonly<{ onOpenLocation: () => void }>) {
  const branding = useBranding().data?.branding;
  const { locations, selectedId } = useLocations();
  const photo = locations.find((location) => location.id === selectedId)?.location_image;
  const tagline = branding?.home_header_tagline?.trim();

  return (
    <CityPhotoHeader testID="home-hero" photo={photo}>
      <XStack alignItems="flex-start" justifyContent="space-between" gap={UI_SPACE.inner}>
        <YStack flex={1} minWidth={0}>
          {tagline ? (
            <Text
              testID="home-hero-tagline"
              role="heading"
              fontSize={24}
              lineHeight={30}
              fontWeight="700"
              letterSpacing={-0.5}
              color="$color"
            >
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
