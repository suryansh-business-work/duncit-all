import {
  coverImageUrl,
  isFreePod,
  isPodPast,
  participationInputFrom,
  podHistoryStatusKey,
  podParticipationActions,
} from '@duncit/utils';
import PodHistoryActions from '../PodHistoryActions';
import LeaveRow from '../PodHistoryActions/LeaveRow';
import { Alert, Box, Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { notify } from '../../../components/notify';
import { usePricing } from '../../../hooks/usePricing';
import { useBrandingAssets } from '../../../hooks/useBrandingAssets';
import { podUrl } from '../../../utils/seoUrls';
import { useDateFormat } from '../../../utils/dateFormat';
import { useTranslation } from '../../../i18n/useTranslation';
import SectionHeader from '../../../components/SectionHeader';
import PodHistoryTimeline from '../PodHistoryTimeline';
import PodProductOrdersCard from '../PodProductOrdersCard';
import PodChallengesSection from '../../../components/pod-challenge/PodChallengesSection';
import ReplacementNotice from '../ReplacementNotice';
import type { PodHistoryItem } from '../queries';
import { makeSupportPath, refundLabel } from './supportPath';
import { usePodHistoryDownloads } from './usePodHistoryDownloads';
import PodHistorySummaryCard from './PodHistorySummaryCard';
import PaymentCard from './PaymentCard';
import RateVisitCard from './RateVisitCard';
import { useBookingFacts } from './useBookingFacts';
import PodHistoryTermsLinks from './PodHistoryTermsLinks';

interface Props {
  item: PodHistoryItem;
  /** True once the server says this pod has no Backout attempts left. Absent
   * while that query is still open, which renders the same as "not maxed". */
  backoutMaxed?: boolean;
  /** True once the server says this free pod's spot cancellations are used up. */
  cancelSpotMaxed?: boolean;
  backingOut: boolean;
  rejoining: boolean;
  /** True while a free pod's "Cancel Spot" is in flight. */
  cancellingSpot?: boolean;
  onBackout: () => void;
  onRejoin: () => void;
  onCancelSpot?: () => void;
}

export default function PodHistoryDetails({
  item,
  backoutMaxed = false,
  cancelSpotMaxed = false,
  backingOut,
  rejoining,
  cancellingSpot = false,
  onBackout,
  onRejoin,
  onCancelSpot,
}: Readonly<Props>) {
  /*
    What this booking may still be offered, and what it may claim.

    From the shared rules rather than from the membership status: a pod that
    has already happened has nothing left to back out of, a booking with no
    refund in play has no refund to report, and after the date the word is
    Visited rather than Joined.
  */
  const gate = podParticipationActions(
    participationInputFrom(item.participation, item.pod?.pod_date_time, item.pod?.pod_type),
  );
  const { formatDateTime } = useDateFormat();
  const { t } = useTranslation();
  const { format, backoutDeductionPct } = usePricing();
  const { termsUrl } = useBrandingAssets();
  const { invoiceState, ticketState, downloadInvoice, downloadTicket } = usePodHistoryDownloads(item, t);
  const { ticket, payment } = useBookingFacts(item);
  const pod = item.pod;
  const isDeleted = !!pod?.is_deleted;
  const imageUrl = coverImageUrl(pod?.pod_images_and_videos);
  const podDetailsPath = pod?.club_slug && pod?.pod_id ? podUrl(pod.club_slug, pod.pod_id) : '';
  // The pod's own start time, which is where the server closes rejoin too — an
  // end-time window offered the button for hours after rejoin had stopped working.
  const podPast = isPodPast(pod?.pod_date_time);
  // Rejoin is offered only for a backed-out booking whose pod has not started
  // and is not deleted — the free, no-payment path back in.
  const canRejoin = item.status === 'BACKED_OUT' && !isDeleted && !!pod?.id && !podPast;
  // A free pod is left by cancelling the spot — never a backout.
  const free = isFreePod(pod?.pod_type);
  // A pod the member went to: it can be rated and its photos seen.
  const visited = item.status === 'JOINED' && podPast && !isDeleted && !!pod?.id;
  const statusLabel = t(podHistoryStatusKey(item));
  const refundText = refundLabel(gate.refundStatus, t);
  const priceCaption =
    pod?.pod_type === 'FREE'
      ? t('mweb.podHistory.freePod')
      : t('mweb.podHistory.paidPod', {
          vars: { amount: format(pod?.pod_amount ?? 0) },
        });
  const dateText = pod?.pod_date_time ? formatDateTime(pod.pod_date_time) : t('mweb.podHistory.dateNotAvailable');

  return (
    <Stack data-testid="pod-history-details" sx={{ width: '100%', gap: `${spacing.sectionGap}px` }}>
      <PodHistorySummaryCard
        item={item}
        ticket={ticket}
        payment={payment}
        imageUrl={imageUrl}
        statusLabel={statusLabel}
        refundText={refundText}
        showRefundState={gate.showRefundState}
        coinsRefunded={gate.coinsRefunded}
        dateText={dateText}
        priceCaption={priceCaption}
      />

      {visited && <RateVisitCard to={`/pod/${pod.id}/feedback`} />}

      <Stack data-testid="ph-actions-card" sx={{ gap: `${spacing.md}px` }}>
        <PodHistoryActions
          item={item}
          isDeleted={isDeleted}
          podDetailsPath={podDetailsPath}
          supportPath={makeSupportPath(item, gate.refundStatus, t)}
          photosPath={visited ? `/pod/${pod.id}/media` : undefined}
          ticketLoading={!pod?.id || ticketState.loading}
          invoiceLoading={invoiceState.loading}
          onDownloadTicket={downloadTicket}
          onDownloadInvoice={downloadInvoice}
        />
        {/* Both of these promise something that is still to come, so neither
            belongs on a pod that has already happened: nobody can fill that
            seat now, and the refund question is already settled. */}
        {!podPast && !free && (canRejoin || item.status === 'BACKOUT_IN_PROCESS') && (
          <ReplacementNotice deductionPct={backoutDeductionPct} />
        )}
        {!podPast && gate.refundStatus === 'PENDING' && (
          <Alert severity="info" data-testid="ph-refund-pending">
            {t('mweb.podHistory.refundPendingNote')}
          </Alert>
        )}
      </Stack>

      {payment && podPast && <PaymentCard payment={payment} />}

      <PodProductOrdersCard podId={pod?.id} />

      {!isDeleted && (
        <LeaveRow
          joined={item.status === 'JOINED'}
          canBackout={gate.canBackout}
          backoutMaxed={backoutMaxed}
          backingOut={backingOut}
          onBackout={onBackout}
          canCancelSpot={gate.canCancelSpot}
          cancelSpotMaxed={cancelSpotMaxed}
          cancellingSpot={cancellingSpot}
          onCancelSpot={onCancelSpot}
          canRejoin={canRejoin}
          rejoining={rejoining}
          onRejoin={onRejoin}
          showRefundState={gate.showRefundState}
          refundLabel={refundText}
          onShowRefundStatus={() =>
            notify(
              t('mweb.podHistory.refundStatusToast', {
                vars: { status: refundText },
              }),
              'info',
            )
          }
        />
      )}

      {/* A coming pod closes on the way out and its terms; a past one on its history. */}
      {!podPast && <PodHistoryTermsLinks termsUrl={termsUrl} />}

      {pod?.id && <PodChallengesSection podId={pod.id} finishedOnly />}

      <Box data-testid="ph-timeline-card">
        <Box sx={{ mb: `${spacing.md}px` }}>
          <SectionHeader testId="ph-timeline-header" title={t('mweb.podHistory.timeline')} />
        </Box>
        <PodHistoryTimeline item={item} />
      </Box>

      {podPast && <PodHistoryTermsLinks termsUrl={termsUrl} />}
    </Stack>
  );
}
