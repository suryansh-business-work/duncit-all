import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { isVenueInsightRangeTooLong, VENUE_SMART_FLAGS } from '@duncit/utils';

import { DEFAULT_PERIOD } from '@/components/dashboard-period/dashboardPeriod';
import { PeriodPicker } from '@/components/dashboard-period/PeriodPicker';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { FloorCard } from './FloorCard';
import { FootfallCard } from './FootfallCard';
import { SalesCard } from './SalesCard';
import { ShareReport } from './ShareReport';
import { useFloorStats, useFootfall, useInsightWindow, useSales } from './useInsights';

/** The picked venue's report over the period the owner picks: sales, visitors, then tables, and Share. */
function InsightsBody({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [choice, setChoice] = useState(DEFAULT_PERIOD);
  const { window, timeZone } = useInsightWindow(choice);
  const tooLong = isVenueInsightRangeTooLong(window);
  const showFootfall = isOn(VENUE_SMART_FLAGS.FOOTFALL);
  const showFloor = isOn(VENUE_SMART_FLAGS.TABLES) || isOn(VENUE_SMART_FLAGS.TABLE_MONITORING);
  const sales = useSales(venueId, window, timeZone, !tooLong);
  const footfall = useFootfall(venueId, window, timeZone, showFootfall && !tooLong);
  const floor = useFloorStats(venueId, window, showFloor && !tooLong);
  // Shared once every part has been read for this period, so the report never goes out half loaded.
  const ready = [sales, footfall, floor].every((part) => !part.loading && !part.failed);

  return (
    <YStack gap={16}>
      <PeriodPicker choice={choice} window={window} onChange={setChoice} />
      {tooLong ? (
        <Text testID="venue-smart-insights-too-long" role="alert" fontSize={14} color="$color">
          {t('venueSmartCameras.insights.tooLong')}
        </Text>
      ) : (
        <SalesCard state={sales} against={choice.preset === 'TODAY' ? 'yesterday' : 'before'} />
      )}
      {showFootfall && !tooLong ? <FootfallCard state={footfall} /> : null}
      {showFloor && !tooLong ? <FloorCard state={floor} /> : null}
      {sales.data && ready && !tooLong ? (
        <ShareReport
          parts={{ sales: sales.data, footfall: footfall.data, floor: floor.data }}
          days={window.days}
        />
      ) : null}
    </YStack>
  );
}

/**
 * Venue Smart: Reports — sales, paid orders and the average order; visitors in
 * and out by hour with the busiest hour (while footfall counting is on) and how
 * the tables were used, over the dashboard's own periods, with Share.
 */
export function InsightsScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('venueSmart.more.insights')}
      testID="venue-smart-insights-screen"
      on={isOn(VENUE_SMART_FLAGS.REPORTS)}
    >
      {(venueId) => <InsightsBody venueId={venueId} />}
    </VenueSmartPage>
  );
}
