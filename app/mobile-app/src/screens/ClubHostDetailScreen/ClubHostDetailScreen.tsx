import { useMemo, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { hostEngagementValuesOf } from '@duncit/forms/schemas';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { AttendeeAvatar } from '@/components/attendance/AttendeeAvatar';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { HostContactCard } from '@/components/club-admin/hosts/HostContactCard';
import { HostEngagementForm } from '@/components/club-admin/hosts/HostEngagementForm';
import { HostPodsTabs } from '@/components/club-admin/hosts/HostPodsTabs';
import { HostScoreCard } from '@/components/club-admin/hosts/HostScoreCard';
import { useClubHostDetail } from '@/hooks/useClubHostDetail';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * Club Admin › Your Clubs › Hosts › one host — the twin of the Partners
 * console's /club-admin/clubs/:clubId/hosts/:userId (rule 27): how to reach
 * them, a warning when they have gone quiet, this month's score with past
 * months beside it, the engagement status the club admin keeps, and their pods
 * in this club.
 */
export function ClubHostDetailScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ClubHostDetail'>>();
  const { clubId, userId } = params;
  const detail = useClubHostDetail(clubId, userId);
  const { host } = detail;
  const [saved, setSaved] = useState(false);
  // Only the two filed values decide the form's starting point, so a re-read
  // that changed neither does not reset what the admin is typing.
  const statusKey = host?.engagement_status_key;
  const note = host?.engagement_note;
  const engagement = useMemo(
    () => hostEngagementValuesOf({ engagement_status_key: statusKey, engagement_note: note }),
    [statusKey, note],
  );

  return (
    <StackScreen title={host?.name ?? t('clubAdmin.hosts.hostsAction')} testID="club-host-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {detail.isLoading && !host ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-host-loading"
              color="$primary"
            />
          ) : null}
          {detail.hasError ? (
            <LoadErrorNotice testID="club-host-error" onRetry={detail.refetch} />
          ) : null}
          {detail.notFound ? (
            <Text testID="club-host-not-found" fontSize={14} color="$muted" textAlign="center">
              {t('clubAdmin.hosts.notFound')}
            </Text>
          ) : null}
          {host ? (
            <>
              <XStack alignItems="center" gap={12}>
                <AttendeeAvatar uri={host.photo_url ?? ''} name={host.name} size={48} />
                <YStack flex={1} gap={spacing.xs}>
                  <Text fontSize={12} fontWeight="600" color="$muted" numberOfLines={1}>
                    {t('clubAdmin.hosts.detailEyebrow', { vars: { club: host.club_name } })}
                  </Text>
                  <Text
                    testID="club-host-name"
                    role="heading"
                    fontSize={22}
                    fontWeight="800"
                    color="$color"
                  >
                    {host.name}
                  </Text>
                </YStack>
              </XStack>
              <HostContactCard host={host} />
              <HostScoreCard host={host} />
              {saved ? (
                <Text testID="club-host-saved" fontSize={13} color="$success">
                  {t('clubAdmin.hosts.saved')}
                </Text>
              ) : null}
              <HostEngagementForm
                statuses={host.statuses}
                value={engagement}
                updatedAt={host.engagement_updated_at}
                onSubmit={(values) => {
                  setSaved(false);
                  return detail.saveEngagement(values);
                }}
                onSaved={() => setSaved(true)}
              />
              <HostPodsTabs clubId={clubId} hostId={userId} />
            </>
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
