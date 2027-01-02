import { Text, XStack } from 'tamagui';
import {
  STUDIO_ACTIVITY_COPY,
  compactAmount,
  studioActivityBars,
  type StudioEarnings,
  type StudioHomeId,
} from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { InfoTip } from '@/components/InfoTip';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { TrendBars } from './TrendBars';

interface Props {
  studio: StudioHomeId;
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
  const copy = STUDIO_ACTIVITY_COPY[studio];
  const bars = studioActivityBars(studio, earnings.bars);
  const busy = bars.some((bar) => bar.value > 0);
  const title = t(copy.title);
  return (
    <Reveal enter={3}>
      <SurfaceCard testID="studio-activity" gap={spacing.md}>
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
    </Reveal>
  );
}
