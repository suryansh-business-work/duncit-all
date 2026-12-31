import { XStack } from 'tamagui';

import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile, PENDING_VALUE } from './InsightTile';
import { useClubKpis } from './useClubKpis';

/** The admin's clubs over the period: pods, seats booked, how full they were, and new followers. */
export function ClubHighlights({ window }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const kpis = useClubKpis(window);
  const fill = kpis ? `${Math.round(kpis.fill_rate * 100)}%` : PENDING_VALUE;
  return (
    <HighlightsSection>
      <XStack gap={10}>
        <InsightTile
          testID="club-pods"
          label={t('studioApp.dashboard.club.pods')}
          value={kpis?.total_pods ?? PENDING_VALUE}
          hint={t('studioApp.dashboard.club.podsHint')}
        />
        <InsightTile
          testID="club-bookings"
          label={t('studioApp.dashboard.club.bookings')}
          value={kpis?.total_bookings ?? PENDING_VALUE}
          hint={t('studioApp.dashboard.club.bookingsHint')}
        />
      </XStack>
      <XStack gap={10}>
        <InsightTile
          testID="club-fill"
          label={t('studioApp.dashboard.club.fill')}
          value={fill}
          hint={t('studioApp.dashboard.club.fillHint')}
        />
        <InsightTile
          testID="club-followers"
          label={t('studioApp.dashboard.club.followers')}
          value={kpis?.new_followers ?? PENDING_VALUE}
          hint={t('studioApp.dashboard.club.followersHint')}
        />
      </XStack>
    </HighlightsSection>
  );
}
