import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { SectionHeader } from '@/components/SectionHeader';
import { coverImageUrl, isFreePod, isPodPast, podHistoryStatusKey } from '@duncit/utils';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';
import { useBookingFacts } from '@/hooks/useBookingFacts';
import { canRejoin, podHistoryGate, refundLabel } from '@/utils/pod-history';
import { PodHistoryActions } from '../PodHistoryActions';
import { LeaveRow } from '../PodHistoryActions/LeaveRow';
import { PodHistoryTimeline } from '../PodHistoryTimeline';
import { PodProductOrdersCard } from '../PodProductOrdersCard';
import { PodChallengesSection } from '@/components/challenge/PodChallengesSection';
import { ReplacementNotice } from '../ReplacementNotice';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { PaymentCard } from './PaymentCard';
import { PodHistorySummary } from './PodHistorySummary';
import { RateVisitCard } from './RateVisitCard';
import type { PodHistoryDetailsProps } from './types';

/** Membership details body — summary, actions, timeline and terms links.
 * RN twin of mWeb's PodHistoryDetails. */
export function PodHistoryDetails(props: Readonly<PodHistoryDetailsProps>) {
  const {
    item,
    notice,
    deductionPct,
    onBackoutTerms,
    onGeneralTerms,
    productOrders,
    ordersLoading,
  } = props;
  const { t } = useTranslation();
  const pod = item.pod;
  const image = coverImageUrl(pod?.pod_images_and_videos);
  const gate = podHistoryGate(item);
  // A free pod is left by cancelling the spot, never a backout.
  const free = isFreePod(pod?.pod_type);
  const { ticket, payment } = useBookingFacts(pod?.id, item.payment_id);
  const statusLabel = t(podHistoryStatusKey(item));
  // Neither notice belongs on a pod that has already happened: nobody can fill
  // that seat now, and the refund question is already settled.
  const podPast = isPodPast(pod?.pod_date_time);
  const showReplacement =
    !podPast && !free && (canRejoin(item) || item.status === 'BACKOUT_IN_PROCESS');
  const isDeleted = !!pod?.is_deleted;
  // A pod the member went to: it can be rated and its photos seen.
  const visited = item.status === 'JOINED' && podPast && !isDeleted && !!pod?.id;

  const terms = (
    <XStack testID="ph-terms" flexWrap="wrap" justifyContent="center" gap={spacing.sm}>
      <Text
        pressStyle={PRESS_STYLE.inline}
        hitSlop={12}
        testID="ph-backout-terms"
        role="button"
        aria-label={t('mweb.podHistory.backoutTerms')}
        onPress={onBackoutTerms}
        fontSize={13}
        fontWeight="500"
        color="$muted"
      >
        {t('mweb.podHistory.backoutTerms')}
      </Text>
      <Text aria-hidden fontSize={13} color="$muted">
        ·
      </Text>
      <Text
        pressStyle={PRESS_STYLE.inline}
        hitSlop={12}
        testID="ph-general-terms"
        role="button"
        aria-label={t('mweb.podHistory.generalTerms')}
        onPress={onGeneralTerms}
        fontSize={13}
        fontWeight="500"
        color="$muted"
      >
        {t('mweb.podHistory.generalTerms')}
      </Text>
    </XStack>
  );

  return (
    <YStack gap={spacing.sectionGap}>
      {/* The tour's first step. It lives here and not on the history LIST
          because the ticket and back-out controls only exist on this screen —
          and a tour that resolves on the list would open there, one step long,
          and record itself as shown. */}
      <TourAnchor tour="booking" anchor="booking-summary">
        <PodHistorySummary
          item={item}
          gate={gate}
          ticket={ticket}
          payment={payment}
          image={image}
          statusLabel={statusLabel}
        />
      </TourAnchor>

      {visited ? <RateVisitCard onRate={props.onRate} /> : null}

      <YStack testID="ph-actions-card" gap={spacing.md}>
        <PodHistoryActions {...props} onPhotos={visited ? props.onPhotos : undefined} />
        {showReplacement ? <ReplacementNotice deductionPct={deductionPct} /> : null}
        {!podPast && gate.refundStatus === 'PENDING' ? (
          <Text testID="ph-refund-pending" fontSize={12} color="$muted">
            {t('mweb.podHistory.refundPendingNote')}
          </Text>
        ) : null}
        {notice ? (
          <Text testID="ph-notice" role="alert" fontSize={13} fontWeight="700" color="$accent">
            {notice}
          </Text>
        ) : null}
      </YStack>

      {payment && podPast ? <PaymentCard payment={payment} /> : null}

      <PodProductOrdersCard orders={productOrders ?? []} loading={ordersLoading ?? false} />

      {isDeleted ? null : (
        <LeaveRow
          item={item}
          canBackout={gate.canBackout}
          canCancelSpot={gate.canCancelSpot}
          cancellingSpot={props.cancellingSpot ?? false}
          onCancelSpot={props.onCancelSpot}
          backoutMaxed={props.backoutMaxed ?? false}
          showRefundState={gate.showRefundState}
          refundText={refundLabel(gate.refundStatus, t)}
          showRejoin={canRejoin(item)}
          backingOut={props.backingOut}
          rejoining={props.rejoining}
          onBackout={props.onBackout}
          onBackoutBlocked={props.onBackoutBlocked}
          onRejoin={props.onRejoin}
          onRefundStatus={props.onRefundStatus}
        />
      )}

      {/* A coming pod closes on the way out and its terms; a past one on its history. */}
      {podPast ? null : terms}

      {pod?.id ? <PodChallengesSection podId={pod.id} finishedOnly /> : null}

      <YStack testID="ph-timeline-card" gap={spacing.md}>
        <SectionHeader title={t('mweb.podHistory.timeline')} />
        <PodHistoryTimeline item={item} />
      </YStack>

      {podPast ? terms : null}
    </YStack>
  );
}
