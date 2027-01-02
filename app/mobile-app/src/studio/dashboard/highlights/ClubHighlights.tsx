import { XStack } from 'tamagui';
import { STUDIO_PENDING_VALUE } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile } from './InsightTile';
import { useClubKpis } from './useClubKpis';

/** The admin's clubs over the period: pods, seats booked, how full they were, and new followers. */
export function ClubHighlights({ window }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const kpis = useClubKpis(window);
  const fill = kpis ? `${Math.round(kpis.fill_rate * 100)}%` : STUDIO_PENDING_VALUE;
  return (
    <HighlightsSection>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="club-pods"
          label={t('studioApp.dashboard.club.pods')}
          value={kpis?.total_pods ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.club.podsHint')}
        />
        <InsightTile
          testID="club-bookings"
          label={t('studioApp.dashboard.club.bookings')}
          value={kpis?.total_bookings ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.club.bookingsHint')}
        />
      </XStack>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="club-fill"
          label={t('studioApp.dashboard.club.fill')}
          value={fill}
          hint={t('studioApp.dashboard.club.fillHint')}
        />
        <InsightTile
          testID="club-followers"
          label={t('studioApp.dashboard.club.followers')}
          value={kpis?.new_followers ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.club.followersHint')}
        />
      </XStack>
    </HighlightsSection>
  );
}
