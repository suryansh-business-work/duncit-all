import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import {
  podPriceCaption,
  refundLabel,
  type podHistoryGate,
  type PodMembership,
} from '@/utils/pod-history';
import { formatDateTime } from '@/utils/date-format';

import { PodHistoryCover } from '../PodHistoryCover';
import { Chip, STATUS_CHIP } from './detailsParts';

interface PodHistorySummaryProps {
  item: PodMembership;
  gate: ReturnType<typeof podHistoryGate>;
  image: string | null | undefined;
  statusLabel: string;
}

/** The booking's photo with its status, then title, date, price and chips. */
export function PodHistorySummary({
  item,
  gate,
  image,
  statusLabel,
}: Readonly<PodHistorySummaryProps>) {
  const { t } = useTranslation();
  const pod = item.pod;
  const seats = item.seats ?? 1;
  const hasChips = gate.showRefundState || gate.coinsRefunded > 0 || seats > 1;
  return (
    <SurfaceCard padding={0} borderRadius={radii.xl} overflow="hidden">
      <PodHistoryCover uri={image} testID="ph-cover">
        <Chip label={statusLabel} tone={STATUS_CHIP[item.status].tone} />
      </PodHistoryCover>
      <YStack gap={4} padding={spacing.card}>
        <Text role="heading" fontSize={20} fontWeight="700" color="$color">
          {pod?.pod_title ?? t('mweb.podHistory.podDetailsTitle')}
        </Text>
        <Text fontSize={13} color="$muted">
          {pod?.pod_date_time
            ? formatDateTime(pod.pod_date_time)
            : t('mweb.podHistory.dateNotAvailable')}
        </Text>
        <Text fontSize={13} color="$muted">
          {podPriceCaption(pod?.pod_type, pod?.pod_amount, t)}
        </Text>
        {hasChips ? (
          <XStack gap={8} flexWrap="wrap" paddingTop={4}>
            {/* No refund state at all unless one is actually in play, and the
            word comes from the request rather than the booking — the
            booking's own copy is never written for a partial. */}
            {gate.showRefundState ? (
              <Chip
                label={t('mweb.podHistory.refundChip', {
                  vars: { status: refundLabel(gate.refundStatus, t) },
                })}
                tone="muted"
              />
            ) : null}
            {gate.coinsRefunded > 0 ? (
              <Chip label={`${t('mweb.coin.refundCoins')}: ${gate.coinsRefunded}`} tone="muted" />
            ) : null}
            {seats > 1 ? (
              <Chip
                label={t('mweb.podHistory.seatsChip', { vars: { count: seats } })}
                tone="muted"
              />
            ) : null}
          </XStack>
        ) : null}
      </YStack>
    </SurfaceCard>
  );
}
