import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { isVenueInsightRangeTooLong, VENUE_SMART_FLAGS } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { DEFAULT_PERIOD } from '@/components/dashboard-period/dashboardPeriod';
import { PeriodPicker } from '@/components/dashboard-period/PeriodPicker';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { FloorCard } from './FloorCard';
import { FootfallCard } from './FootfallCard';
import { useFloorStats, useFootfall, useInsightWindow } from './useInsights';

/** The picked venue's report over the period the owner picks: visitors, then tables. */
function InsightsBody({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [choice, setChoice] = useState(DEFAULT_PERIOD);
  const { window, timeZone } = useInsightWindow(choice);
  const tooLong = isVenueInsightRangeTooLong(window);
  const showFootfall = isOn(VENUE_SMART_FLAGS.FOOTFALL);
  const showFloor = isOn(VENUE_SMART_FLAGS.TABLES) || isOn(VENUE_SMART_FLAGS.TABLE_MONITORING);
  const footfall = useFootfall(venueId, window, timeZone, showFootfall && !tooLong);
  const floor = useFloorStats(venueId, window, showFloor && !tooLong);

  return (
    <YStack gap={16}>
      <PeriodPicker choice={choice} window={window} onChange={setChoice} />
      {tooLong ? (
        <Text testID="venue-smart-insights-too-long" role="alert" fontSize={14} color="$color">
          {t('venueSmartCameras.insights.tooLong')}
        </Text>
      ) : null}
      {showFootfall && !tooLong ? <FootfallCard state={footfall} /> : null}
      {showFloor && !tooLong ? <FloorCard state={floor} /> : null}
      {showFootfall || showFloor ? null : (
        <EmptyState
          testID="venue-smart-insights-empty"
          icon="insights"
          title={t('venueSmartCameras.insights.emptyTitle')}
          hint={t('venueSmartCameras.insights.emptyHint')}
        />
      )}
    </YStack>
  );
}

/**
 * Venue Smart: Reports — visitors in and out by hour with the busiest hour
 * (while footfall counting is on) and how the tables were used, over the
 * dashboard's own periods.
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
