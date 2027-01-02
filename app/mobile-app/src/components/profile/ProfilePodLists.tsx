import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { PROFILE_PAST_PREVIEW, profilePodTimeline } from '@duncit/utils';

import { ProfilePodCard } from '@/components/profile/ProfilePodCard';
import { ProfilePodPills, type PodsWhen } from '@/components/profile/ProfilePodPills';
import { ProfilePodRow } from '@/components/profile/ProfilePodRow';
import { useDetailNav } from '@/hooks/useDetailNav';
import type { ProfilePod, ProfilePodsKind } from '@/hooks/useProfilePods';
import { useTranslation } from '@/hooks/useTranslation';
import { profilePodText } from '@/utils/profile-pod-text';
import { RiseItem } from '@/animations/RiseItem';

/** The pills over a tab's pods: Upcoming as big cards with the latest past ones
 * under them, Past as rows. mWeb twin: profile-tabs/ProfilePodLists. */
export function ProfilePodLists({
  pods,
  kind,
}: Readonly<{ pods: ProfilePod[]; kind: ProfilePodsKind }>) {
  const { t } = useTranslation();
  const { openPod } = useDetailNav();
  const [when, setWhen] = useState<PodsWhen>('upcoming');
  const { upcoming, past } = profilePodTimeline(pods);
  const rows = when === 'past' ? past : past.slice(0, PROFILE_PAST_PREVIEW);
  const props = (pod: ProfilePod) => ({
    pod,
    text: profilePodText(pod, kind, t),
    onPress: () => openPod(pod.club_slug, pod.pod_id, pod.id),
  });

  return (
    <YStack gap={24}>
      <ProfilePodPills
        value={when}
        upcoming={upcoming.length}
        past={past.length}
        onChange={setWhen}
      />
      {(when === 'upcoming' ? upcoming : past).length === 0 ? (
        <Text testID={`profile-pods-none-${when}`} fontSize={14} color="$muted">
          {when === 'upcoming' ? t('mweb.profile.noUpcomingPods') : t('mweb.profile.noPastPods')}
        </Text>
      ) : null}
      {when === 'upcoming'
        ? upcoming.map((pod, index) => (
            <RiseItem key={pod.id} index={index}>
              <ProfilePodCard {...props(pod)} />
            </RiseItem>
          ))
        : null}
      {rows.length > 0 ? (
        <YStack gap={16}>
          {when === 'upcoming' ? (
            <Text role="heading" fontSize={15} fontWeight="700" color="$color" paddingTop={8}>
              {t('mweb.profile.pastPods')}
            </Text>
          ) : null}
          {rows.map((pod, index) => (
            <RiseItem key={pod.id} index={index}>
              <ProfilePodRow {...props(pod)} />
            </RiseItem>
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}
