import { XStack } from 'tamagui';
import { LIVE_DESK_REFRESH_MS } from '@duncit/utils';

import { DEFAULT_PERIOD } from '@/components/dashboard-period/dashboardPeriod';
import { useTranslation } from '@/hooks/useTranslation';

import { Figure } from '../insights/Figure';
import { useFootfall, useInsightWindow } from '../insights/useInsights';
import { useLiveRefresh } from '../orders/useOrdersBoard';
import { DeskCard } from './DeskCard';
import { keepingLast } from './deskState';

/** How many people are inside now, and how many came in today. */
export function GuestsCard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { window, timeZone } = useInsightWindow(DEFAULT_PERIOD);
  const footfall = useFootfall(venueId, window, timeZone, true);
  useLiveRefresh(footfall.retry, LIVE_DESK_REFRESH_MS);
  return (
    <DeskCard
      title={t('venueSmartCameras.insights.footfall.title')}
      testID="live-desk-guests"
      state={keepingLast(footfall)}
    >
      {footfall.data ? (
        <XStack gap={10} flexWrap="wrap">
          <Figure
            testID="live-desk-inside"
            label={t('venueSmartWebFloor.liveDesk.kpi.inside')}
            value={footfall.data.inside_now}
            strong
          />
          <Figure
            testID="live-desk-visitors"
            label={t('venueSmartWebFloor.liveDesk.kpi.visitors')}
            value={footfall.data.total_in}
          />
        </XStack>
      ) : null}
    </DeskCard>
  );
}
