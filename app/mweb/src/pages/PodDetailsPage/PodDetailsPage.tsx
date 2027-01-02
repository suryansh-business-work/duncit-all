import { backoutAttemptsLeft as attemptsLeftFor } from '@duncit/utils';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Alert, Box, Stack } from '@mui/material';
import { VenueAgreementCard } from '@duncit/availability-calendar';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import { categoryPath } from '../../utils/category-match';
import PodHero from '../pod-details-page/PodHero';
import PodOverview from '../pod-details-page/PodOverview';
import StickyPodActionPanel from '../pod-details-page/StickyPodActionPanel';
import PodDetailAccordions from '../pod-details-page/PodDetailAccordions';
import PodGoingRow from '../../components/pod-details/PodGoingRow';
import PodMapSection from '../../components/pod-details/PodMapSection';
import PodSocialBar from '../pod-details-page/PodSocialBar';
import ChatPreviewCard from '../../components/chat-preview/ChatPreviewCard';
import PodChallengesSection from '../../components/pod-challenge/PodChallengesSection';
import { AIRY } from '../../components/ui-standard';
import AdSlot from '../../components/ads/AdSlot';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useStudioMode } from '../../StudioModeContext';
import { STUDIO_HOME_PATH } from '../../studio-mode';
import LocationMismatchDialog from '../../components/LocationMismatchDialog';
import { useStatusUpload } from '../../components/status-upload/StatusUploadProvider';
import { PodDetailsSkeleton } from '../pod-details-page/queries';
import BookingTermsCard from '../../components/booking-terms/BookingTermsCard';
import ScheduleChangeCard from '../../components/booking-terms/ScheduleChangeCard';
import DetailNotice from '../../components/DetailNotice';
import PodCommerceSection from './PodCommerceSection';
import { usePodRentalPicks } from '../pod-rent/usePodRentalPicks';
import PodDetailsDialogs from './PodDetailsDialogs';
import SmartIncentiveOfferDialog from '../pod-details-page/SmartIncentiveOfferDialog';
import PodHashtagsAndSupport from './PodHashtagsAndSupport';
import { usePodDetailsData } from './usePodDetailsData';
import { PlaceChargesConfirmDialog, usePlaceChargesConfirm } from '../pod-details-page/place-charges';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

export default function PodDetailsPage() {
  const { clubSlug = '', podSlug = '' } = useParams();
  const navigate = useNavigate();
  const { setMode } = useStudioMode();
  const { t } = useTranslation();
  const { openPodPicker } = useStatusUpload();
  const [search] = useSearchParams();
  const referralFromUrl = search.get('ref');
  const { compute: priceCompute, format: priceFormat, currency: priceCurrency } = usePricing();
  const showProducts = useFeatureFlag('is_product_visible');
  const {
    slugResolution, id, data, error, peopleData, spotFillData, onJoinMeeting,
    seatsByUser, pod, locationPrompt, productSelection, actions,
    isFree, isPodHost, joined, isExpired, smartIncentive, refetch,
  } = usePodDetailsData({ clubSlug, podSlug, referralFromUrl, navigate });
  // Held here (not in the shop card) because Book reads them: a free pod with picks goes through checkout.
  const rentalPicks = usePodRentalPicks(id);
  const hasRentalPicks = Object.keys(rentalPicks.picks).length > 0;
  const placeCharges = usePlaceChargesConfirm(pod, priceCurrency); // Join / Book ask first when the venue bills its own charges.

  // The skeleton is for a page with nothing to show yet, so both halves wait on
  // DATA, never on `loading`. `cache-and-network` answers a revisit from the
  // cache while `loading` is still true, and Apollo 4 sets `loading` again on
  // every refetch — gating on it put the skeleton back on every Back and after
  // every join/save. Waiting on `data` still covers the gap between the slug
  // resolving and POD_DETAILS starting, so there is no "Pod not found." flash.
  const slugPending = slugResolution.loading && !slugResolution.data;
  const detailsPending = !!id && !error && !data;
  if (slugPending || detailsPending) return <PodDetailsSkeleton />;
  // The slug lookup FAILING is not the same as the pod not existing. A request
  // the retry link will not retry — an abort, a 4xx — leaves `id` empty with no
  // error of its own on POD_DETAILS, and that fell straight through to "Pod not
  // found.": the page reads as a deleted pod and hides the only thing that
  // would explain it. Report whichever query actually failed.
  const failure = slugResolution.error ?? error;
  if (failure) return <DetailNotice severity="error" message={failure.message} testId="pod-details-error" />;
  if (!pod) return <DetailNotice severity="warning" message={t('mweb.podDetails.notFound')} testId="pod-details-not-found" />;

  const club = (data?.clusters ?? data?.clubs ?? []).find((c: any) => c.id === pod.club_id) ?? null;
  const clubCategoryCrumbs = categoryPath(data?.categories ?? [], club?.super_category_id, club?.category_id);
  const location = (data?.locations ?? []).find((l: any) => l.id === pod.location_id);
  const venue = (data?.publicVenues ?? []).find((item: any) => item.id === pod.venue_id);
  const allPeople: any[] = peopleData?.publicUsersByIds ?? [];
  const peopleById = new Map(allPeople.map((p: any) => [p.user_id, p]));
  const allHosts: any[] = data?.publicHosts ?? [];
  const hostsById = new Map(allHosts.map((h: any) => [h.user_id, h]));
  const podHosts = (pod.pod_hosts_id ?? []).map((uid: string) => {
    const h = hostsById.get(uid);
    const p = peopleById.get(uid);
    return {
      user_id: uid,
      full_name: h?.full_name || p?.full_name || null,
      passport_photo_url: h?.passport_photo_url || null,
      profile_photo: p?.profile_photo || null,
    };
  });

  return (
    <Stack
      spacing={AIRY.section}
      data-testid="pod-details-screen"
      sx={{
        // Out of the shell's own padding: the cover is edge to edge, the rest
        // sits on the 24px gutter.
        mt: -2,
        mx: -AIRY.gutter,
        px: AIRY.gutter,
        // Kept on the page, unlike the other surfaces: the shell already
        // reserves the bottom bar, but StickyPodActionPanel puts a second
        // fixed bar above it that only this page has to clear.
        pb: 'calc(var(--duncit-bottom-nav-height, 72px) + env(safe-area-inset-bottom) + 48px)',
      }}
    >
      <Stack useFlexGap spacing={AIRY.cluster} sx={RISE_CHILDREN_SX}>
        <Box sx={{ mx: -AIRY.gutter }}>
          <PodHero
            media={pod.pod_images_and_videos ?? []}
            title={pod.pod_title}
            saved={actions.displaySaved}
            saveLoading={actions.savePending}
            onBack={() => navigate(-1)}
            onToggleSave={actions.onToggleSave}
            onShare={actions.onShare}
          />
        </Box>
        <PodOverview pod={pod} isFree={isFree} isHost={isPodHost} priceFormat={priceFormat} onAddStatus={() => openPodPicker(pod.id)} categoryCrumbs={clubCategoryCrumbs} />
        {data?.me && <ScheduleChangeCard podId={pod.id} onAnswered={refetch} />}
        <PodMapSection pod={pod} location={location} venue={venue} onJoinMeeting={onJoinMeeting}>
          <PodGoingRow pod={pod} attendees={allPeople} spotFills={spotFillData?.podSpotFills ?? []} seatsByUser={seatsByUser} isExpired={isExpired} />
        </PodMapSection>
        {/* Only the pod's host and the venue's owner are sent one, each their own side. */}
        {pod.my_venue_agreement && <VenueAgreementCard agreement={pod.my_venue_agreement} />}
        <PodSocialBar
          podId={pod.id}
          initialLiked={!!pod.liked_by_me}
          initialLikeCount={pod.like_count ?? 0}
          initialCommentCount={pod.comment_count ?? 0}
          viewerId={data?.me?.user_id ?? null}
        />
      </Stack>

      <PodChallengesSection podId={pod.id} />

      <PodDetailAccordions pod={pod} club={club} hosts={podHosts} isFree={isFree} priceCompute={priceCompute} categoryCrumbs={clubCategoryCrumbs}>
        <PodCommerceSection
          pod={pod}
          priceFormat={priceFormat}
          productSelection={productSelection}
          showProducts={showProducts}
          seats={actions.seats}
          picks={rentalPicks}
          joined={joined}
          isExpired={isExpired}
        />
        {!isFree && !isExpired && <BookingTermsCard podId={pod.id} spotPrice={Number(pod.pod_amount)} currency={priceCurrency} />}
      </PodDetailAccordions>

      <ChatPreviewCard kind="POD" id={pod.id} isExpired={isExpired} />
      <AdSlot position="POD_DETAILS" variant="banner" />
      <PodHashtagsAndSupport pod={pod} />

      <StickyPodActionPanel
        pod={pod}
        isFree={isFree}
        isHost={isPodHost}
        priceFormat={priceFormat}
        smartIncentive={smartIncentive.offer}
        membershipState={data?.podMembershipState}
        joining={actions.joinState.loading}
        backingOut={actions.backoutState.loading}
        restoringSpot={actions.cancelBackoutState.loading}
        cancellingSpot={actions.cancelSpotState.loading}
        seats={actions.seats}
        onSeatsChange={actions.setSeats}
        // A free pod with items to rent is paid for: the rentals go through checkout.
        onJoinFree={placeCharges.confirmFirst(hasRentalPicks ? actions.onPaidCheckout : actions.onJoinFree)}
        onBackout={() => actions.setBackoutOpen(true)}
        onKeepSpot={actions.openKeepSpot}
        onCancelSpot={() => actions.setCancelSpotOpen(true)}
        onPaidCheckout={placeCharges.confirmFirst(actions.onPaidCheckout)}
        onCopyReferral={actions.onCopyReferral}
        onGoToDashboard={() => {
          setMode('HOST');
          navigate(STUDIO_HOME_PATH.HOST);
        }}
      />
      {actions.snack && (
        <Alert severity="info" data-testid="pod-details-snack" onClose={() => actions.setSnack(null)}>
          {actions.snack}
        </Alert>
      )}
      <PodDetailsDialogs
        actions={actions}
        membershipState={data?.podMembershipState}
        currency={priceCurrency}
        backoutAttemptsLeft={attemptsLeftFor(data?.podMembershipState)}
      />
      <SmartIncentiveOfferDialog incentive={smartIncentive} unitPrice={Number(pod.pod_amount) || 0} onBook={placeCharges.confirmFirst(actions.onPaidCheckout)} />
      <PlaceChargesConfirmDialog {...placeCharges.dialog} />
      <LocationMismatchDialog kind="POD" {...locationPrompt} />
    </Stack>
  );
}
