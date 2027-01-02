import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { nothingUpcoming } from '@duncit/utils';

import { RequestEventCard } from '@/components/event-request';
import { ProfilePodLists } from '@/components/profile/ProfilePodLists';
import { ListSkeleton } from '@/components/Skeleton';
import { useProfilePods, type ProfilePodsKind } from '@/hooks/useProfilePods';
import { useTranslation } from '@/hooks/useTranslation';

const SIDE_PADDING = spacing.screen;

interface Props {
  userId: string;
  kind: ProfilePodsKind;
  /** The host's name, on SOMEONE ELSE's hosted tab: with nothing coming up,
   * the viewer may request an event. Absent on the owner's own profile. */
  requestFromHost?: string;
}

/**
 * A profile tab's pods — the ones this member joined, or the ones they host —
 * split into Upcoming and Past, each opening its pod. A host with nothing
 * coming up offers the viewer "Request an event" under them.
 * Twin of mWeb's `ProfilePodsPanel` (rule 27).
 */
export function ProfilePodsPanel({ userId, kind, requestFromHost }: Readonly<Props>) {
  const { t } = useTranslation();
  const { pods, isLoading, error } = useProfilePods(userId, kind);
  const request =
    kind === 'hosted' && requestFromHost !== undefined && nothingUpcoming(pods) ? (
      <RequestEventCard targetType="HOST" targetId={userId} targetName={requestFromHost} />
    ) : null;

  if (isLoading && pods.length === 0)
    return <ListSkeleton testID={`profile-pods-${kind}-loading`} />;
  if (error) {
    return (
      <Text
        testID={`profile-pods-${kind}-error`}
        role="alert"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {t('mweb.profile.podsLoadFailed')}
      </Text>
    );
  }
  if (pods.length === 0) {
    return (
      <YStack paddingHorizontal={SIDE_PADDING} paddingBottom={24}>
        <Text
          testID={`profile-pods-${kind}-empty`}
          textAlign="center"
          fontSize={14}
          fontWeight="500"
          color="$muted"
          paddingVertical={40}
        >
          {kind === 'joined' ? t('mweb.profile.noJoinedPods') : t('mweb.profile.noHostedPods')}
        </Text>
        {request}
      </YStack>
    );
  }
  return (
    <YStack
      testID={`profile-pods-${kind}`}
      gap={16}
      paddingHorizontal={SIDE_PADDING}
      paddingTop={20}
      paddingBottom={24}
    >
      <ProfilePodLists pods={pods} kind={kind} />
      {request}
    </YStack>
  );
}
