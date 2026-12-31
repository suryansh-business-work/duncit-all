import { Text, XStack, YStack } from 'tamagui';

import { AccountButton } from '@/components/AccountButton';
import { NotificationsBell } from '@/components/notifications';
import { AIRY_SPACE, UI_SPACE } from '@/components/ui-standard';
import { useBranding } from '@/hooks/useBranding';
import { TourAnchor } from '@/tours/TourAnchor';

import { HeaderLocationRow } from './HeaderLocationRow';

/**
 * The Home header: the place on the left, the bell and the avatar on the
 * right, and the admin tagline as one quiet line under them. Search lives in
 * Home's own search bar, so the header carries no search button here. mWeb
 * twin: HeaderHomeHero.
 */
export function HomeHero({ onOpenLocation }: Readonly<{ onOpenLocation: () => void }>) {
  const tagline = useBranding().data?.branding?.home_header_tagline?.trim();

  return (
    <YStack testID="home-hero" paddingHorizontal={AIRY_SPACE.gutter} paddingTop={8}>
      <XStack height={48} alignItems="center" justifyContent="space-between" gap={16}>
        <XStack flex={1} minWidth={0}>
          <HeaderLocationRow flat onOpen={onOpenLocation} />
        </XStack>
        <XStack alignItems="center" gap={UI_SPACE.tight}>
          <TourAnchor tour="home" anchor="home-notifications">
            <NotificationsBell />
          </TourAnchor>
          <TourAnchor tour="home" anchor="home-profile">
            <AccountButton />
          </TourAnchor>
        </XStack>
      </XStack>
      {tagline ? (
        <Text
          testID="home-hero-tagline"
          role="heading"
          fontSize={14}
          lineHeight={20}
          color="$muted"
          marginTop={8}
        >
          {tagline}
        </Text>
      ) : null}
    </YStack>
  );
}
