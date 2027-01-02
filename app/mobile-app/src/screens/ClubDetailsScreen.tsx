import { Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { EmptyState } from '@/components/EmptyState';
import { useGoBack } from '@/hooks/useGoBack';
import { AppBackground } from '@/components/AppBackground';
import { ClubBottomBar } from '@/components/details/club/ClubBottomBar';
import { ClubBody } from '@/components/details/ClubBody';
import { DetailHero, HeroButton } from '@/components/details/DetailHero';
import { DetailSkeleton } from '@/components/Skeleton';
import { useDetailNav } from '@/hooks/useDetailNav';
import { useClubDetails, useResolvedClubId } from '@/hooks/useDetails';
import { useLocationMismatch } from '@/hooks/useLocationMismatch';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { LocationMismatchDialog } from '@/components/LocationMismatchDialog';
import { useClubFollow } from '@/hooks/useFollow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { shareUrl } from '@/services/share-link';
import type { RootStackParamList } from '@/navigation/types';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ChatPreviewCard } from '@/components/chat-preview/ChatPreviewCard';

const DEEP_LINK_BASE = 'https://duncit.com/club';

/** Club details — opened from club cards/headers. Hero + summary + moments +
 * the club's upcoming pods. */
export function ClubDetailsScreen() {
  const { t } = useTranslation();
  const { brand } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const goBack = useGoBack();
  const barRoom = useMeasuredHeight();
  const route = useRoute<RouteProp<RootStackParamList, 'ClubDetails'>>();
  // Doc id from in-app nav, or resolved from a shared /club/:clubSlug link.
  const { clubId, resolving } = useResolvedClubId(route.params);
  const { club, pods, members, followingUserIds, categoryCrumbs, isLoading, followingInitially } =
    useClubDetails(clubId);
  const {
    following,
    busy: followBusy,
    toggle: toggleFollow,
  } = useClubFollow(clubId, followingInitially);
  const { openPod } = useDetailNav();
  const locationPrompt = useLocationMismatch(
    club ? { id: club.location_id, zone: club.locality } : null,
  );

  const handleShare = async () => {
    /* istanbul ignore next */
    if (!club) return;
    const url = await shareUrl('CLUB', club.club_id, `${DEEP_LINK_BASE}/${club.club_id}`);
    await Share.share({ title: club.club_name, message: `${club.club_name} — ${url}`, url });
  };

  const openChat = () => {
    /* istanbul ignore next */
    if (!club) return;
    navigation.navigate('ChatRoom', { clubId: club.id, title: club.club_name });
  };

  const content = club ? (
    <RefreshScrollView flex={1}>
      <DetailHero
        media={club.club_feature_images_and_videos}
        onBack={goBack}
        placeholder={<MaterialIcons name="groups" size={72} color={brand} />}
      >
        <HeroButton
          overMedia
          testID="hb-share"
          icon="share"
          label={t('mweb.common.share')}
          onPress={handleShare}
        />
      </DetailHero>
      <Reveal>
        <ClubBody
          club={club}
          pods={pods}
          members={members}
          followingUserIds={followingUserIds}
          categoryCrumbs={categoryCrumbs}
          onOpenPod={(pod) => openPod(pod.club_slug, pod.pod_id, pod.id)}
          onOpenMember={(userId) => navigation.navigate('PublicProfile', { userId })}
          onOpenVenue={(venueId) => navigation.navigate('VenueDetails', { venueId })}
        />
      </Reveal>
      <YStack height={20} />
      <ChatPreviewCard kind="CLUB" id={club.id} onOpen={openChat} onJoinClub={toggleFollow} />
      {/* The join bar floats over the page's foot. */}
      <YStack testID="club-bar-room" height={24 + barRoom.height} />
    </RefreshScrollView>
  ) : (
    <YStack flex={1} alignItems="center" justifyContent="center">
      <EmptyState
        icon="groups"
        title="This club is unavailable."
        testID="club-details-error"
        actionLabel={t('mweb.common.goBack')}
        onAction={goBack}
      />
    </YStack>
  );

  // A shared link is still being resolved to a club — hold the skeleton, as
  // PodDetailsScreen does, instead of reading "This club is unavailable." for the
  // whole lookup.
  const showSkeleton = resolving || (isLoading && !club);

  return (
    <YStack flex={1} testID="club-details-screen">
      <AppBackground />
      {/* Top safe-area: page content must never overlap the device's
          notification/status bar (matches the StackScreen scaffold). */}
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {showSkeleton ? <DetailSkeleton testID="club-details-loading" /> : content}
        {club && !showSkeleton ? (
          <ClubBottomBar
            following={following}
            busy={followBusy}
            onToggleFollow={() => fireAndForget(toggleFollow())}
            onOpenChat={openChat}
            onLayout={barRoom.onLayout}
          />
        ) : null}
      </SafeAreaView>
      <LocationMismatchDialog kind="CLUB" {...locationPrompt} />
    </YStack>
  );
}
