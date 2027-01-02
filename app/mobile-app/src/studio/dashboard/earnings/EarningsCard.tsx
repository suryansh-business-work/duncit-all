import { Text, XStack, YStack } from 'tamagui';
import {
  STUDIO_EARNINGS_COPY,
  compactAmount,
  formatMoney,
  type StudioEarnings,
  type StudioHomeId,
} from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { DuncitButton } from '@/components/DuncitButton';
import { InfoTip } from '@/components/InfoTip';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { PeriodPicker } from '@/components/dashboard-period/PeriodPicker';
import type {
  DashboardPeriodChoice,
  DashboardWindow,
} from '@/components/dashboard-period/dashboardPeriod';
import { TrendBars } from './TrendBars';

export interface EarningsState {
  earnings: StudioEarnings | null;
  failed: boolean;
  retry: () => void;
}

interface Props {
  studio: StudioHomeId;
  choice: DashboardPeriodChoice;
  window: DashboardWindow;
  onPeriodChange: (next: DashboardPeriodChoice) => void;
  state: EarningsState;
}

/** The figure, its chart, or what stands in for them while loading, on failure or when the period is empty. */
function EarningsBody({ state }: Readonly<{ state: EarningsState }>) {
  const { t } = useStudioCopy();
  const { earnings, failed, retry } = state;
  if (failed) {
    return (
      <YStack gap={12} testID="earnings-failed">
        <Text fontSize={14} color="$muted">
          {t('studioApp.dashboard.earnings.failed')}
        </Text>
        <DuncitButton
          testID="earnings-retry"
          label={t('studioApp.dashboard.earnings.retry')}
          variant="soft"
          onPress={retry}
        />
      </YStack>
    );
  }
  if (!earnings) {
    return (
      <Text testID="earnings-loading" fontSize={14} color="$muted">
        {t('studioApp.dashboard.earnings.loading')}
      </Text>
    );
  }
  const total = formatMoney(earnings.total, { symbol: earnings.currency, compact: true });
  return (
    <YStack gap={12}>
      <Text testID="earnings-total" role="heading" fontSize={34} fontWeight="800" color="$color">
        {total}
      </Text>
      {earnings.total > 0 ? (
        <TrendBars
          testID="earnings"
          bars={earnings.bars.map((bar) => ({
            start: bar.start,
            unit: bar.unit,
            value: bar.earning,
          }))}
          format={(value) => `${earnings.currency}${compactAmount(value)}`}
        />
      ) : (
        <Text testID="earnings-empty" fontSize={14} color="$muted">
          {t('studioApp.dashboard.earnings.empty')}
        </Text>
      )}
    </YStack>
  );
}

/**
 * The top of every studio's dashboard: what the partner earned over the
 * period they pick, and how it moved week by week or month by month. The
 * figure is the Partner console dashboard's own, for this studio.
 */
export function EarningsCard({ studio, choice, window, onPeriodChange, state }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const title = t('studioApp.dashboard.earnings.title');
  return (
    <Reveal enter={2}>
      <SurfaceCard testID="studio-earnings" gap={spacing.md}>
        <XStack alignItems="center" gap={8}>
          <Text role="heading" fontSize={19} fontWeight="700" color="$color">
            {title}
          </Text>
          <InfoTip
            testID="earnings-info"
            title={title}
            text={t(STUDIO_EARNINGS_COPY[studio].info)}
          />
        </XStack>
        <PeriodPicker choice={choice} window={window} onChange={onPeriodChange} />
        <EarningsBody state={state} />
        <Text testID="earnings-caption" fontSize={12} color="$muted">
          {t(STUDIO_EARNINGS_COPY[studio].caption)}
        </Text>
      </SurfaceCard>
    </Reveal>
  );
}
