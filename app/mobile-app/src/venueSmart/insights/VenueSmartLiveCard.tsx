import { XStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { HomeSection } from '@/venueSmart/home/HomeSection';
import { DEFAULT_PERIOD } from '@/components/dashboard-period/dashboardPeriod';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../devices/LoadStates';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { Figure } from './Figure';
import { useEvery, useFloorStats, useFootfall, useInsightWindow } from './useInsights';

/** How often the live card asks again while the dashboard is open. */
export const LIVE_REFRESH_MS = 60_000;

function LiveFigures({
  venueId,
  footfallOn,
  tablesOn,
}: Readonly<{ venueId: string; footfallOn: boolean; tablesOn: boolean }>) {
  const { t } = useTranslation();
  const { window, timeZone } = useInsightWindow(DEFAULT_PERIOD);
  const footfall = useFootfall(venueId, window, timeZone, footfallOn);
  const floor = useFloorStats(venueId, window, tablesOn);
  useEvery(footfall.retry, LIVE_REFRESH_MS);
  useEvery(floor.retry, LIVE_REFRESH_MS);
  const people = footfall.data;
  const tables = floor.data;
  return (
    <XStack gap={10} flexWrap="wrap">
      {footfallOn ? (
        <LoadStates state={footfall} testID="venue-smart-live-footfall">
          <Figure
            testID="venue-smart-live-inside"
            label={t('venueSmartCameras.insights.live.insideNow')}
            value={people?.inside_now ?? 0}
            plain
            centered
          />
          <Figure
            testID="venue-smart-live-in"
            label={t('venueSmartCameras.insights.live.todayIn')}
            value={people?.total_in ?? 0}
            plain
            centered
          />
        </LoadStates>
      ) : null}
      {tablesOn ? (
        <LoadStates state={floor} testID="venue-smart-live-floor">
          <Figure
            testID="venue-smart-live-tables"
            label={t('venueSmartCameras.insights.live.tablesInUse')}
            value={t('venueSmartCameras.insights.floor.ofTables', {
              vars: { used: tables?.tables_in_use ?? 0, total: tables?.total_tables ?? 0 },
            })}
            plain
            centered
          />
        </LoadStates>
      ) : null}
    </XStack>
  );
}

/**
 * Venue Smart's live card for the Venue Studio home: people inside now,
 * today's visitors and tables in use, refreshed every minute. Shows nothing
 * without a venue, or while neither footfall nor the reports are on.
 */
export function VenueSmartLiveCard({ venueId }: Readonly<{ venueId: string | null }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const footfallOn = isOn(VENUE_SMART_FLAGS.FOOTFALL);
  const tablesOn = isOn(VENUE_SMART_FLAGS.REPORTS) && isOn(VENUE_SMART_FLAGS.TABLES);
  if (!venueId || !(footfallOn || tablesOn)) return null;
  return (
    <HomeSection testID="venue-smart-live-card" title={t('venueSmartCameras.insights.live.title')}>
      <LiveFigures venueId={venueId} footfallOn={footfallOn} tablesOn={tablesOn} />
    </HomeSection>
  );
}
