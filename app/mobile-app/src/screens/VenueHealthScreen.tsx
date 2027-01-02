import type { ReactNode } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { HealthBreakdown, HealthMeter } from '@/components/health';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useVenueHealth } from '@/hooks/useHealth';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Venue Health detail for an owned venue — the meter as a hero card, then the
 * breakdown and admin remarks. RN twin of mWeb's VenueHealthPage. */
export function VenueHealthScreen() {
  const { t } = useTranslation();
  const route = useRoute<RouteProp<RootStackParamList, 'VenueHealth'>>();
  const venueId = route.params?.venueId ?? '';
  const { health, isLoading, error, reload } = useVenueHealth(venueId);

  let body: ReactNode;
  if (isLoading && !health) {
    body = (
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="venue-health-loading"
          color="$primary"
        />
      </YStack>
    );
  } else if (error) {
    body = (
      <Text
        role="alert"
        testID="venue-health-error"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {toErrorMessage(error)}
      </Text>
    );
  } else if (health) {
    body = (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: spacing.sectionGap,
        }}
      >
        <RiseItem index={0}>
          <SurfaceCard alignItems="center" padding={24}>
            <HealthMeter
              score={health.total_score}
              band={health.band}
              label={t('mweb.venueHealth.venueHealth')}
            />
          </SurfaceCard>
        </RiseItem>
        <HealthBreakdown score={health} onAppealed={reload} />
      </RefreshScrollView>
    );
  } else {
    body = (
      <Text
        testID="venue-health-missing"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$muted"
      >
        Venue health is not available for this venue.
      </Text>
    );
  }

  return (
    <StackScreen title={health?.subject_label || 'Venue Health'} testID="venue-health-screen">
      {body}
    </StackScreen>
  );
}
