import { XStack } from 'tamagui';

import { StatTile } from '@/components/studio/StatTile';
import { useClubAdminDashboard } from '@/hooks/useClubAdminDashboard';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { HighlightsSection } from './HighlightsSection';

/** The last 30 days across the admin's clubs, from the Club Admin dashboard's own query. */
export function ClubHighlights() {
  const { t } = useStudioCopy();
  const { data } = useClubAdminDashboard('30d');
  return (
    <HighlightsSection>
      <XStack gap={10}>
        <StatTile label={t('studioApp.dashboard.clubs')} value={data.clubs.length} size="lg" />
        <StatTile label={t('studioApp.dashboard.pods')} value={data.kpis.total_pods} size="lg" />
      </XStack>
      <XStack gap={10}>
        <StatTile label={t('studioApp.dashboard.bookings')} value={data.kpis.total_bookings} />
        <StatTile label={t('studioApp.dashboard.attendees')} value={data.kpis.total_attendees} />
      </XStack>
    </HighlightsSection>
  );
}
