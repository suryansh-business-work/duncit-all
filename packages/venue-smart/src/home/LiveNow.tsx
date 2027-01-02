import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { SmartFlags } from '../common/flags';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import Figure from '../insights/Figure';
import { WEB_FLOOR_STATS, WEB_FOOTFALL } from '../insights/insights.documents';
import { DEFAULT_INSIGHT_PERIOD, floorVars, footfallVars } from '../insights/insightWindow';
import { useInsightWindow } from '../insights/useInsightWindow';
import { HomeCard } from './HomeCard';
import { liveFiguresSx } from './homePhone';

/** How often the home asks again while it is open. */
export const HOME_REFRESH_MS = 60_000;
const FAILED = 'venueSmartCameras.common.loadFailed';

/**
 * Venue Smart's live card for the Venue Studio home: people inside now,
 * today's visitors and tables in use, read again every minute. Nothing while
 * neither footfall nor the reports are on.
 */
export default function LiveNow({ venueId, isOn }: Readonly<{ venueId: string; isOn: SmartFlags['isOn'] }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { window, timeZone } = useInsightWindow(DEFAULT_INSIGHT_PERIOD);
  const footfallOn = isOn(VENUE_SMART_FLAGS.FOOTFALL);
  const tablesOn = isOn(VENUE_SMART_FLAGS.REPORTS) && isOn(VENUE_SMART_FLAGS.TABLES);
  const footfall = useQuery(WEB_FOOTFALL, { variables: footfallVars(venueId, window, timeZone), skip: !footfallOn, fetchPolicy: 'cache-and-network', pollInterval: HOME_REFRESH_MS });
  const floor = useQuery(WEB_FLOOR_STATS, { variables: floorVars(venueId, window), skip: !tablesOn, fetchPolicy: 'cache-and-network', pollInterval: HOME_REFRESH_MS });
  if (!footfallOn && !tablesOn) return null;
  const people = footfall.data?.venueFootfall;
  const tables = floor.data?.venueFloorStats;
  return (
    <HomeCard title={t('venueSmartCameras.insights.live.title')} testId="venue-smart-live-card">
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1.25 }, liveFiguresSx]}>
        {footfallOn ? (
          <LoadState loading={!people} error={people ? null : footfall.error} failedKey={FAILED} onRetry={reread(footfall.refetch, 'homeFootfall')} testId="venue-smart-live-footfall">
            {people ? (
              <>
                <Figure testId="venue-smart-live-inside" label={t('venueSmartCameras.insights.live.insideNow')} value={people.inside_now} strong />
                <Figure testId="venue-smart-live-in" label={t('venueSmartCameras.insights.live.todayIn')} value={people.total_in} />
              </>
            ) : null}
          </LoadState>
        ) : null}
        {tablesOn ? (
          <LoadState loading={!tables} error={tables ? null : floor.error} failedKey={FAILED} onRetry={reread(floor.refetch, 'homeFloor')} testId="venue-smart-live-floor">
            {tables ? (
              <Figure
                testId="venue-smart-live-tables"
                label={t('venueSmartCameras.insights.live.tablesInUse')}
                value={t('venueSmartCameras.insights.floor.ofTables', { vars: { used: tables.tables_in_use, total: tables.total_tables } })}
              />
            ) : null}
          </LoadState>
        ) : null}
      </Stack>
    </HomeCard>
  );
}
