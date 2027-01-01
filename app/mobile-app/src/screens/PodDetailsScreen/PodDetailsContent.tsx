import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useWindowDimensions } from 'react-native';
import { YStack } from 'tamagui';
import { podPhase, podCoverHeight, POD_HERO_MAX_HEIGHT } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { DetailHero, HeroButton } from '@/components/details/DetailHero';
import { BookingTermsCard } from '@/components/booking-terms/BookingTermsCard';
import { ScheduleChangeCard } from '@/components/booking-terms/ScheduleChangeCard';
import { PodAccordions } from '@/components/details/PodAccordions';
import { PodGoingRow } from '@/components/details/PodGoingRow';
import { PodInfo } from '@/components/details/PodInfo';
import { PodSchedule } from '@/components/details/PodSchedule';
import { PodSocialBar } from '@/components/details/PodSocialBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { AIRY_SPACE } from '@/components/ui-standard';
import { VenueAgreementCard } from '@/components/venue-offer/VenueAgreementCard';
import type { PodDetail, usePodDetails } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { usePublicFinance } from '@/hooks/usePublicFinance';
import type { CartLineMeta } from '@/stores/cart.store';
import type { RootStackParamList } from '@/navigation/types';

import { PodChallengesSection } from '@/components/challenge/PodChallengesSection';

import { PodDetailsFooter } from './PodDetailsFooter';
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

/** The loaded pod: the cover, the title, the ticket (when, where, who), then the
 * sections, the shop, the club, the chat and the help row. */
export function PodDetailsContent(props: Readonly<PodDetailsContentProps>) {
  const { pod, navigation, actions, saved } = props;
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  // Over, not merely started: an ongoing pod can still be booked, so it reads as a live one.
  const isExpired = podPhase(pod.pod_date_time, pod.pod_end_date_time) === 'PREVIOUS';
  const openProfile = (userId: string) => navigation.navigate('PublicProfile', { userId });
  return (
    <RefreshScrollView
      flex={1}
      contentContainerStyle={{ paddingBottom: props.bookingBarHeight + AIRY_SPACE.section }}
    >
      <DetailHero
        controls="surface"
        height={podCoverHeight(width, POD_HERO_MAX_HEIGHT)}
        whole
        media={pod.pod_images_and_videos}
        onBack={props.goBack}
      >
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
      <YStack gap={AIRY_SPACE.section} paddingTop={AIRY_SPACE.gutter}>
        <YStack gap={AIRY_SPACE.cluster}>
          <Reveal index={0}>
            <PodInfo
              pod={pod}
              categoryCrumbs={props.categoryCrumbs}
              isHost={props.isPodHost}
              onStatusAdded={props.refetch}
            />
          </Reveal>
          <ScheduleChangeCard podId={pod.id} onAnswered={props.refetch} />
          <Reveal index={1}>
            <PodSchedule
              pod={pod}
              venue={props.venue}
              location={props.location}
              onOpenVenue={(venueId) => navigation.navigate('VenueDetails', { venueId })}
              onJoinMeeting={() => actions.onJoinMeeting(pod.id)}
            >
              <PodGoingRow
                pod={pod}
                people={props.people}
                spotFills={props.spotFills}
                seatsByUser={props.seatsByUser}
                isExpired={isExpired}
                onOpenProfile={openProfile}
              />
            </PodSchedule>
          </Reveal>
          {/* The venue booking's agreement — only its host and the venue's owner get one. */}
          {pod.my_venue_agreement ? (
            <YStack paddingHorizontal={AIRY_SPACE.gutter}>
              <VenueAgreementCard agreement={pod.my_venue_agreement} />
            </YStack>
          ) : null}
          <Reveal index={2}>
            <PodSocialBar
              liked={props.liked}
              likeCount={props.likeCount}
              commentCount={props.commentCount}
              onToggleLike={props.toggleLike}
              onOpenComments={props.onOpenComments}
            />
          </Reveal>
        </YStack>
        <PodChallengesSection podId={pod.id} />
        <PodAccordions
          pod={pod}
          people={props.people}
          categoryCrumbs={props.categoryCrumbs}
          isFree={props.isFree}
          gstPct={props.finance.gstPct}
          currency={props.finance.currency}
          onOpenClub={() => props.openClub(pod.club_slug)}
          onOpenProfile={openProfile}
        >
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
            <YStack paddingHorizontal={AIRY_SPACE.gutter}>
              <BookingTermsCard
                podId={pod.id}
                spotPrice={Number(pod.pod_amount)}
                currency={props.finance.currency}
              />
            </YStack>
          ) : null}
        </PodAccordions>
        <PodDetailsFooter
          pod={pod}
          navigation={navigation}
          membershipStatus={props.membershipState?.status ?? undefined}
          isExpired={isExpired}
        />
      </YStack>
    </RefreshScrollView>
  );
}
