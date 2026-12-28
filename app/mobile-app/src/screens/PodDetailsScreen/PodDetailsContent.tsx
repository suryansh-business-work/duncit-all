import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';
import { podPhase } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { AdSlot } from '@/components/ads/AdSlot';
import { DetailHero, HeroButton } from '@/components/details/DetailHero';
import { BookingTermsCard } from '@/components/booking-terms/BookingTermsCard';
import { ScheduleChangeCard } from '@/components/booking-terms/ScheduleChangeCard';
import { PodAccordions } from '@/components/details/PodAccordions';
import { PodContactSupportLink } from '@/components/details/PodContactSupportLink';
import { ChatPreviewCard } from '@/components/chat-preview/ChatPreviewCard';
import { PodInfo } from '@/components/details/PodInfo';
import { PodSchedule } from '@/components/details/PodSchedule';
import { PodSocialBar } from '@/components/details/PodSocialBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { VenueAgreementCard } from '@/components/venue-offer/VenueAgreementCard';
import type { PodDetail, usePodDetails } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { usePublicFinance } from '@/hooks/usePublicFinance';
import type { CartLineMeta } from '@/stores/cart.store';
import type { RootStackParamList } from '@/navigation/types';

import { PodChallengesSection } from '@/components/challenge/PodChallengesSection';

import { PodShopSection } from './PodShopSection';
import type { PodDetailActions } from './usePodDetailActions';

type PodDetailsData = ReturnType<typeof usePodDetails>;

interface PodDetailsContentProps extends Pick<
  PodDetailsData,
  | 'venue'
  | 'location'
  | 'people'
  | 'spotFills'
  | 'seatsByUser'
  | 'categoryCrumbs'
  | 'refetch'
  | 'membershipState'
> {
  pod: PodDetail;
  navigation: NativeStackNavigationProp<RootStackParamList>;
  goBack: () => void;
  actions: PodDetailActions;
  bookingBarHeight: number;
  isPodHost: boolean;
  isFree: boolean;
  saved: boolean;
  saveIcon: 'bookmark' | 'bookmark-border';
  savePending: boolean;
  toggleSave: () => void;
  liked: boolean;
  likeCount: number;
  commentCount: number;
  toggleLike: () => void;
  onOpenComments: () => void;
  showProducts: boolean;
  selectedProducts: Record<string, number>;
  onSelectionChange: (next: Record<string, number>) => void;
  selectedTotal: number;
  onVariantQuantity: (meta: CartLineMeta, quantity: number) => void;
  finance: ReturnType<typeof usePublicFinance>;
  openClub: (clubSlug?: string | null) => void;
}

/** The loaded pod — hero gallery, overview, schedule/map, the venue agreement
 * (its host and the venue's owner only), social bar, pod shop and the accordion
 * stack. */
export function PodDetailsContent(props: Readonly<PodDetailsContentProps>) {
  const { pod, navigation, actions, saved } = props;
  const { t } = useTranslation();
  // Over, not merely started: an ongoing pod can still be booked, so it reads as a live one.
  const isExpired = podPhase(pod.pod_date_time, pod.pod_end_date_time) === 'PREVIOUS';
  return (
    <RefreshScrollView
      flex={1}
      contentContainerStyle={{ paddingBottom: props.bookingBarHeight + 16 }}
    >
      <DetailHero media={pod.pod_images_and_videos} onBack={props.goBack}>
        <HeroButton
          testID="pod-save"
          icon={props.saveIcon}
          label={saved ? t('mweb.podDetails.saved') : t('mweb.podDetails.save')}
          active={saved}
          loading={props.savePending}
          onPress={props.toggleSave}
        />
        <HeroButton
          testID="pod-share"
          icon="share"
          label={t('mweb.podDetails.share')}
          onPress={actions.onShare}
        />
      </DetailHero>
      <Reveal index={0}>
        <PodInfo
          pod={pod}
          categoryCrumbs={props.categoryCrumbs}
          isHost={props.isPodHost}
          onStatusAdded={props.refetch}
          isExpired={isExpired}
        />
      </Reveal>
      <Reveal index={1}>
        <PodSchedule
          pod={pod}
          venue={props.venue}
          location={props.location}
          onOpenVenue={(venueId) => navigation.navigate('VenueDetails', { venueId })}
          onJoinMeeting={() => actions.onJoinMeeting(pod.id)}
        />
      </Reveal>
      <ScheduleChangeCard podId={pod.id} onAnswered={props.refetch} />
      {/* The venue booking's agreement — only its host and the venue's owner get one. */}
      {pod.my_venue_agreement ? (
        <YStack paddingHorizontal={16} paddingTop={16}>
          <VenueAgreementCard agreement={pod.my_venue_agreement} />
        </YStack>
      ) : null}
      <YStack height={20} />
      <Reveal index={2}>
        <PodSocialBar
          liked={props.liked}
          likeCount={props.likeCount}
          commentCount={props.commentCount}
          onToggleLike={props.toggleLike}
          onOpenComments={props.onOpenComments}
        />
      </Reveal>
      <YStack height={16} />
      <PodChallengesSection podId={pod.id} />
      <PodShopSection
        pod={pod}
        showProducts={props.showProducts}
        selectedProducts={props.selectedProducts}
        onSelectionChange={props.onSelectionChange}
        selectedTotal={props.selectedTotal}
        onVariantQuantity={props.onVariantQuantity}
        seats={actions.seats}
        // The two statuses the server's ALREADY_BOOKED check refuses a second checkout for.
        joined={Boolean(
          props.membershipState?.is_member || props.membershipState?.backout_in_process,
        )}
        isExpired={isExpired}
      />
      {!props.isFree && !isExpired ? (
        <YStack paddingHorizontal={16} paddingTop={16}>
          <BookingTermsCard
            podId={pod.id}
            spotPrice={Number(pod.pod_amount)}
            currency={props.finance.currency}
          />
        </YStack>
      ) : null}
      <Reveal index={4}>
        <PodAccordions
          pod={pod}
          people={props.people}
          spotFills={props.spotFills}
          seatsByUser={props.seatsByUser}
          categoryCrumbs={props.categoryCrumbs}
          isFree={props.isFree}
          gstPct={props.finance.gstPct}
          currency={props.finance.currency}
          onOpenClub={() => props.openClub(pod.club_slug)}
          onOpenProfile={(userId) => navigation.navigate('PublicProfile', { userId })}
        />
      </Reveal>
      <Reveal index={5}>
        <YStack paddingHorizontal={16}>
          <AdSlot position="POD_DETAILS" variant="banner" />
        </YStack>
      </Reveal>
      <YStack height={20} />
      <ChatPreviewCard
        kind="POD"
        id={pod.id}
        reloadKey={props.membershipState?.status ?? undefined}
        isExpired={isExpired}
        onOpen={() =>
          navigation.navigate('ChatRoom', {
            podId: pod.id,
            title: pod.pod_title,
          })
        }
      />
      <PodContactSupportLink
        onPress={() =>
          navigation.navigate('SupportTickets', { podId: pod.id, podTitle: pod.pod_title })
        }
      />
    </RefreshScrollView>
  );
}
