import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';
import type { LivePod } from '@/utils/live-roles';

import { LiveGuestNames } from './LiveGuestNames';

/** What the venue reads about who is coming: the count, how many are in, and their names. */
export function LiveGuestsCard({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="live-guests"
      gap={spacing.sm}
      padding={spacing.lg}
      borderRadius={radii.lg}
      backgroundColor="$surface"
    >
      <XStack alignItems="baseline" gap={spacing.sm}>
        <Text
          testID="live-guest-count"
          fontSize={typography.size.title * 1.5}
          fontWeight="800"
          color="$color"
        >
          {pod.guest_count}
        </Text>
        <Text testID="live-arrived" fontSize={typography.size.hint} fontWeight="700" color="$muted">
          {t('mweb.liveRoles.guestsArrived', { vars: { count: pod.attended_count } })}
        </Text>
      </XStack>
      <LiveGuestNames names={pod.guest_names} />
    </YStack>
  );
}
