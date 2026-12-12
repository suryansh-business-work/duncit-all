import { XStack } from 'tamagui';

import { EarningsSummaryTiles } from '@/components/earnings/EarningsSummaryTiles';
import { StatTile } from '@/components/studio/StatTile';
import { useHostDashboard } from '@/hooks/useHostDashboard';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { HighlightsSection } from './HighlightsSection';

/** The host's pods (all, upcoming, paid) and earnings — the Host Dashboard's own figures. */
export function HostHighlights() {
  const { t } = useStudioCopy();
  const { stats, earnings } = useHostDashboard();
  return (
    <HighlightsSection>
      <XStack gap={10}>
        <StatTile label={t('studioApp.dashboard.pods')} value={stats.total} size="lg" />
        <StatTile label={t('studioApp.dashboard.upcoming')} value={stats.upcoming} size="lg" />
        <StatTile label={t('studioApp.dashboard.paid')} value={stats.paid} />
      </XStack>
      {earnings ? <EarningsSummaryTiles summary={earnings} /> : null}
    </HighlightsSection>
  );
}
