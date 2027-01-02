import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';
import type { LivePod } from '@/utils/live-roles';

import { LiveBar } from './LiveBar';
import { LiveContactRow } from './LiveContactRow';
import { LiveGuestNames } from './LiveGuestNames';
import { LiveGuestsCard } from './LiveGuestsCard';

/** What the club admin reads about arrivals: the count, how full it is and who is booked. */
function ArrivedCard({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <YStack
      gap={spacing.md}
      padding={spacing.lg}
      borderRadius={radii.lg}
      backgroundColor="$surface"
    >
      <XStack alignItems="baseline" gap={spacing.sm}>
        <Text
          testID="live-arrived"
          fontSize={typography.size.title * 1.5}
          fontWeight="800"
          color="$color"
        >
          {pod.attended_count}
        </Text>
        <Text
          testID="live-guest-count"
          fontSize={typography.size.hint}
          fontWeight="700"
          color="$muted"
        >
          {t('mweb.liveRoles.ofGuestsArrived', { vars: { total: pod.guest_count } })}
        </Text>
      </XStack>
      <LiveBar value={pod.attended_count} total={pod.guest_count} />
      <LiveGuestNames names={pod.guest_names} />
    </YStack>
  );
}

/**
 * One live pod as the venue or the club admin sees it: who to ring and who has
 * arrived. No orders, prices or money here.
 */
export function LiveEventDetail({
  role,
  pod,
}: Readonly<{ role: 'venue' | 'clubAdmin'; pod: LivePod }>) {
  const { t } = useTranslation();
  const venue = role === 'venue';
  return (
    <YStack gap={spacing.md} testID="live-event-detail">
      <LiveContactRow
        boxed
        testID="live-host"
        caption={t('mweb.liveRoles.host')}
        contact={pod.host}
      />
      {venue ? (
        <LiveContactRow
          boxed
          testID="live-club-admin"
          caption={t('mweb.liveRoles.clubAdmin')}
          contact={pod.club_admin}
        />
      ) : (
        <LiveContactRow
          boxed
          testID="live-venue"
          caption={t('mweb.liveRoles.venue')}
          contact={pod.venue}
        />
      )}
      {venue ? <LiveGuestsCard pod={pod} /> : <ArrivedCard pod={pod} />}
    </YStack>
  );
}
