import { XStack } from 'tamagui';
import { STUDIO_PENDING_VALUE, formatMoney } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { useHostDashboard } from '@/hooks/useHostDashboard';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile } from './InsightTile';

/**
 * The host's pods in the period and still ahead, the payouts Duncit is still
 * checking, and what is in the wallet now — the Host Dashboard's own figures.
 */
export function HostHighlights({ earnings }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const { stats, wallet, earnings: summary } = useHostDashboard();
  const pending = summary
    ? formatMoney(summary.pending_amount, { symbol: summary.currency_symbol, compact: true })
    : STUDIO_PENDING_VALUE;
  const balance = wallet
    ? formatMoney(wallet.balance, { symbol: wallet.currency_symbol, compact: true })
    : STUDIO_PENDING_VALUE;
  return (
    <HighlightsSection>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="host-pods"
          label={t('studioApp.dashboard.host.pods')}
          value={earnings?.pods ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.host.podsHint')}
        />
        <InsightTile
          testID="host-upcoming"
          label={t('studioApp.dashboard.host.upcoming')}
          value={stats.upcoming}
          hint={t('studioApp.dashboard.host.upcomingHint')}
        />
      </XStack>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="host-pending"
          label={t('studioApp.dashboard.host.pending')}
          value={pending}
          hint={t('studioApp.dashboard.host.pendingHint')}
        />
        <InsightTile
          testID="host-wallet"
          label={t('studioApp.dashboard.host.wallet')}
          value={balance}
          hint={t('studioApp.dashboard.host.walletHint')}
        />
      </XStack>
    </HighlightsSection>
  );
}
