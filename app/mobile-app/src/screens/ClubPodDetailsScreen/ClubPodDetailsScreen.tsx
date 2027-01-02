import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { coverImageUrl } from '@duncit/utils';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PodCoverBox } from '@/components/WholePicture';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { NavRow } from '@/components/club-admin/NavRow';
import {
  PodDetailAttendees,
  PodDetailClub,
  PodDetailFeedback,
  PodDetailHosts,
  PodDetailOverview,
  PodDetailPayments,
  PodDetailTimeline,
  PodDetailViewers,
} from '@/components/club-admin/pod-details';
import { useClubPodDetail } from '@/hooks/useClubPodDetail';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * A club admin's pod detail on the phone — the Tamagui twin of mWeb's
 * /clubs/:clubId/pods/:id and the Partners console's club-admin pod page,
 * which both mount `@duncit/pod-details` at CLUB_ADMIN scope (rule 27).
 *
 * Every section reads the CLUB-SCOPED twin of an admin query, gated
 * server-side on `assertClubAdminForPod`, so another club's pod is FORBIDDEN
 * whatever route reaches this screen. The pods list used to send its "Pod
 * Details" action to the PUBLIC pod page, which shows a club admin none of the
 * roster, money or trail they opened it for.
 *
 * Attendance is a LINK, not a second roster: the board is viewer-aware, so a
 * club admin opening it already sees their own override beside the host's
 * scanner, and there is exactly one screen that writes attendance.
 */
export function ClubPodDetailsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ClubPodDetails'>>();
  const { clubId, podId } = params;
  const detail = useClubPodDetail(podId);
  const pod = detail.pod;
  const cover = coverImageUrl(pod?.pod_images_and_videos);
  const missing = !detail.isLoading && !detail.hasError && !pod;
  const { color: ink } = useThemeColors();

  const editAction = (
    <XStack
      testID="club-pod-detail-edit"
      role="button"
      tabIndex={0}
      aria-label={t('clubAdmin.pods.editPod')}
      hitSlop={2}
      onPress={() => navigation.navigate('ClubPodEdit', { clubId, podId })}
      width={40}
      height={40}
      alignItems="center"
      justifyContent="center"
      borderRadius={20}
      backgroundColor="$surface"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name="edit" size={20} color={ink} />
    </XStack>
  );

  return (
    <StackScreen
      title={pod?.pod_title ?? t('clubAdmin.pods.podDetails')}
      testID="club-pod-details-screen"
      right={editAction}
    >
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {detail.isLoading && !pod ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-pod-details-loading"
              color="$primary"
            />
          ) : null}
          {detail.hasError ? (
            <LoadErrorNotice testID="club-pod-details-error" onRetry={detail.refetch} />
          ) : null}
          {missing ? (
            <Text testID="club-pod-details-missing" fontSize={14} color="$muted" textAlign="center">
              {t('clubAdmin.editor.notFound')}
            </Text>
          ) : null}
          {cover ? <PodCoverBox uri={cover} testID="club-pod-detail-cover" /> : null}
          {pod ? (
            <>
              <PodDetailOverview pod={pod} />
              <PodDetailTimeline pod={pod} />
              <PodDetailHosts hosts={detail.hosts} />
              <PodDetailClub club={pod.club ?? null} />
              <PodDetailFeedback podId={pod.id} />
              <PodDetailViewers podId={pod.id} views={pod.pod_hits} />
              <PodDetailAttendees
                rows={detail.attendees}
                podDateTime={pod.pod_date_time}
                isLoading={detail.isLoading}
              />
              <PodDetailPayments podId={pod.id} />
              {/* The one thing a club admin opens a pod to DO. It is a door to
                  the existing board rather than a roster of its own: one
                  screen writes attendance, and it already knows the caller is
                  a club admin rather than the host. */}
              <SurfaceCard testID="club-pod-detail-attendance" padding={0} overflow="hidden">
                <NavRow
                  testID="club-pod-detail-attendance-link"
                  icon="how-to-reg"
                  label={t('clubAdmin.pods.podAttendance')}
                  onPress={() => navigation.navigate('PodAttendance', { podId: pod.id })}
                />
              </SurfaceCard>
            </>
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
