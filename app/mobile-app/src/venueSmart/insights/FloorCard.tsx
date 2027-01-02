import { Text, XStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../devices/LoadStates';
import type { VenueSmartLoad } from '../devices/useVenueSmartLoad';
import { Figure } from './Figure';
import type { FloorStats } from './useInsights';

function FloorFigures({ stats }: Readonly<{ stats: FloorStats }>) {
  const { t } = useTranslation();
  const stay =
    stats.average_stay_minutes === null
      ? t('venueSmartCameras.insights.floor.noStays')
      : t('venueSmartCameras.insights.floor.minutes', {
          vars: { count: stats.average_stay_minutes },
        });
  return (
    <XStack gap={8} flexWrap="wrap">
      <Figure
        plain
        centered
        testID="venue-smart-floor-in-use"
        label={t('venueSmartCameras.insights.floor.inUse')}
        value={t('venueSmartCameras.insights.floor.ofTables', {
          vars: { used: stats.tables_in_use, total: stats.total_tables },
        })}
      />
      <Figure
        plain
        centered
        testID="venue-smart-floor-visits"
        label={t('venueSmartCameras.insights.floor.visits')}
        value={stats.visits}
      />
      <Figure
        plain
        centered
        testID="venue-smart-floor-stay"
        label={t('venueSmartCameras.insights.floor.averageStay')}
        value={stay}
      />
    </XStack>
  );
}

/** How the tables were used over the period: in use now, stays that ended, and the average stay. */
export function FloorCard({ state }: Readonly<{ state: VenueSmartLoad<FloorStats> }>) {
  const { t } = useTranslation();
  return (
    <SurfaceCard testID="venue-smart-floor" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartCameras.insights.floor.title')}
      </Text>
      <LoadStates state={state} testID="venue-smart-floor">
        {state.data ? <FloorFigures stats={state.data} /> : null}
      </LoadStates>
    </SurfaceCard>
  );
}
