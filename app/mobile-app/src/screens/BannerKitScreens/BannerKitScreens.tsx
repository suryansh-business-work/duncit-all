import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { BannerKitCard } from '@/components/banner-kit/BannerKitCard';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/** A Host Options page's frame: title, hint, scroll — the gate keeps it to hosts. */
export function HostStudioFrame({
  title,
  hint,
  testID,
  children,
}: Readonly<{ title: string; hint: string; testID: string; children: ReactNode }>) {
  return (
    <StackScreen title={title} testID={testID}>
      <ScreenFooterProvider>
        <RefreshScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 16,
            paddingHorizontal: spacing.screen,
            paddingBottom: 48,
          }}
        >
          <YStack gap={16}>
            <Text fontSize={13} color="$muted">
              {hint}
            </Text>
            {children}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}

/**
 * Host Options → Banner Kit (/host/banner-kit): what the signed-in host's pod
 * banners are made from — always their own profile (Partner HostBannerKitPage).
 */
export function HostBannerKitScreen() {
  const { t } = useTranslation();
  return (
    <HostStudioFrame
      title={t('mweb.studioOptions.bannerKit')}
      hint={t('shell.bannerKit.subtitle')}
      testID="host-banner-kit-screen"
    >
      <BannerKitCard entity="HOST" />
    </HostStudioFrame>
  );
}

/**
 * Venue Options → Banner Kit (/venues/banner-kit): what the picked venue's pod
 * banners are made from, at any status (Partner VenueBannerKitPage).
 */
export function VenueBannerKitScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.bannerKit')}
      hint={t('shell.bannerKit.subtitle')}
      testID="venue-banner-kit-screen"
    >
      {(venue) => <BannerKitCard entity="VENUE" venueId={venue.id} />}
    </VenueSetupFrame>
  );
}
