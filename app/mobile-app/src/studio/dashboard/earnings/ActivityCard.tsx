import { Text, XStack } from 'tamagui';
import { compactAmount } from '@duncit/utils';

import { InfoTip } from '@/components/InfoTip';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { TrendBars } from './TrendBars';
import type { EarningBar, EarningStudio, StudioEarnings } from './useStudioEarnings';

interface ActivityCopy {
  title: string;
  caption: string;
  info: string;
  empty: string;
}

/** What each studio's activity chart counts. Keys in full for the key check. */
const COPY: Readonly<Record<EarningStudio, ActivityCopy>> = {
  venue: {
    title: 'studioApp.dashboard.activity.titleVenue',
    caption: 'studioApp.dashboard.activity.captionVenue',
    info: 'studioApp.dashboard.activity.infoVenue',
    empty: 'studioApp.dashboard.activity.emptyVenue',
  },
  host: {
    title: 'studioApp.dashboard.activity.titleHost',
    caption: 'studioApp.dashboard.activity.captionHost',
    info: 'studioApp.dashboard.activity.infoHost',
    empty: 'studioApp.dashboard.activity.emptyPods',
  },
  club: {
    title: 'studioApp.dashboard.activity.titleClub',
    caption: 'studioApp.dashboard.activity.captionClub',
    info: 'studioApp.dashboard.activity.infoClub',
    empty: 'studioApp.dashboard.activity.emptyPods',
  },
  brand: {
    title: 'studioApp.dashboard.activity.titleBrand',
    caption: 'studioApp.dashboard.activity.captionBrand',
    info: 'studioApp.dashboard.activity.infoBrand',
    empty: 'studioApp.dashboard.activity.emptyOrders',
  },
};

/** The count a studio's activity chart draws: orders for a brand, pods for the rest. */
const countOf = (studio: EarningStudio) => (bar: EarningBar) =>
  studio === 'brand' ? bar.orders : bar.pods;

interface Props {
  studio: EarningStudio;
  /** Null while the earnings load or after they failed; the earnings card says which. */
  earnings: StudioEarnings | null;
}

/**
 * How busy the period was, week by week or month by month: completed
 * events for a venue, pods for a host or club, orders for a brand. Drawn from the same answer as the
 * earnings, so the two charts always cover the same bars.
 */
export function ActivityCard({ studio, earnings }: Readonly<Props>) {
  const { t } = useStudioCopy();
  if (!earnings) return null;
  const copy = COPY[studio];
  const count = countOf(studio);
  const bars = earnings.bars.map((bar) => ({
    start: bar.start,
    unit: bar.unit,
    value: count(bar),
  }));
  const busy = bars.some((bar) => bar.value > 0);
  const title = t(copy.title);
  return (
    <SurfaceCard testID="studio-activity" gap={14}>
      <XStack alignItems="center" gap={8}>
        <Text role="heading" fontSize={19} fontWeight="700" color="$color">
          {title}
        </Text>
        <InfoTip testID="activity-info" title={title} text={t(copy.info)} />
      </XStack>
      {busy ? (
        <TrendBars testID="activity" bars={bars} format={compactAmount} height={120} />
      ) : (
        <Text testID="activity-empty" fontSize={14} color="$muted">
          {t(copy.empty)}
        </Text>
      )}
      <Text testID="activity-caption" fontSize={12} color="$muted">
        {t(copy.caption)}
      </Text>
    </SurfaceCard>
  );
}
