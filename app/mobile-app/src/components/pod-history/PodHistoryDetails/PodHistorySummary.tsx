import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { isPodPast } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { BookingPayment, BookingTicket } from '@/hooks/useBookingFacts';
import { useTranslation } from '@/hooks/useTranslation';
import {
  podPriceCaption,
  refundLabel,
  type podHistoryGate,
  type PodMembership,
} from '@/utils/pod-history';

import { PodHistoryCover } from '../PodHistoryCover';
import { StatusPill } from '../StatusPill';
import { statusTone } from '../statusTone';
import { BookingFacts } from './BookingFacts';
import { BookingTicketStub } from './BookingTicketStub';

interface PodHistorySummaryProps {
  item: PodMembership;
  gate: ReturnType<typeof podHistoryGate>;
  ticket: BookingTicket | null;
  payment: BookingPayment | null;
  image: string | null | undefined;
  statusLabel: string;
}

/** The booking drawn as its ticket: photo and state, the facts, then the code
 * for the door while the pod is still to come. mWeb twin:
 * PodHistorySummaryCard. */
export function PodHistorySummary({
  item,
  gate,
  ticket,
  payment,
  image,
  statusLabel,
}: Readonly<PodHistorySummaryProps>) {
  const { t } = useTranslation();
  const pod = item.pod;
  const past = isPodPast(pod?.pod_date_time);
  const qr = item.status === 'JOINED' && !past ? ticket?.qr_token_image : undefined;
  return (
    <SurfaceCard padding={0} borderRadius={radii.xs} overflow="hidden">
      <PodHistoryCover uri={image} testID="ph-cover">
        <StatusPill
          onPhoto
          testID="ph-status-chip"
          tone={statusTone(item.status, past)}
          label={statusLabel}
        />
      </PodHistoryCover>
      <YStack padding={spacing.card}>
        <Text role="heading" fontSize={21} lineHeight={28} fontWeight="700" color="$color">
          {pod?.pod_title ?? t('mweb.podHistory.podDetailsTitle')}
        </Text>
        <BookingFacts
          item={item}
          ticket={ticket}
          payment={payment}
          priceCaption={podPriceCaption(pod?.pod_type, pod?.pod_amount, t)}
          past={past}
        />
        {/* No refund state at all unless one is actually in play, and the word
            comes from the request rather than the booking — the booking's own
            copy is never written for a partial. */}
        {gate.showRefundState || gate.coinsRefunded > 0 ? (
          <XStack gap={spacing.sm} flexWrap="wrap" marginTop={spacing.md}>
            {gate.showRefundState ? (
              <StatusPill
                testID="ph-refund-chip"
                label={t('mweb.podHistory.refundChip', {
                  vars: { status: refundLabel(gate.refundStatus, t) },
                })}
              />
            ) : null}
            {gate.coinsRefunded > 0 ? (
              <StatusPill
                testID="ph-coins-chip"
                label={`${t('mweb.coin.refundCoins')}: ${gate.coinsRefunded}`}
              />
            ) : null}
          </XStack>
        ) : null}
        {qr ? <BookingTicketStub qr={qr} seats={item.seats ?? 1} /> : null}
      </YStack>
    </SurfaceCard>
  );
}
