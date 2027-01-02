import { Text, YStack } from 'tamagui';
import { spacing, typography } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';
import type { LivePod } from '@/utils/live-roles';

import { LiveBar } from './LiveBar';
import { LiveContactRow } from './LiveContactRow';
import { LiveGuestNames } from './LiveGuestNames';
import { LiveSupportButton } from './LiveSupportButton';

/** What the host needs at the door, under the scanner: the count, who is booked and who to ring. */
export function HostScanDetails({
  pod,
  onSupport,
}: Readonly<{ pod: LivePod; onSupport: () => void }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={spacing.md} testID="live-host-details">
      <Text
        testID="live-host-present"
        role="status"
        fontSize={typography.size.title * 1.5}
        fontWeight="800"
        color="$color"
      >
        {pod.attended_count}
        <Text fontSize={typography.size.body} fontWeight="600" color="$muted">
          {` ${t('mweb.liveRoles.ofPresent', { vars: { total: pod.guest_count } })}`}
        </Text>
      </Text>
      <LiveBar value={pod.attended_count} total={pod.guest_count} />
      <LiveGuestNames names={pod.guest_names} />
      <YStack borderTopWidth={1} borderColor="$borderColor" paddingTop={spacing.md}>
        <LiveContactRow
          testID="live-club-admin"
          caption={t('mweb.liveRoles.clubAdmin')}
          contact={pod.club_admin}
        />
      </YStack>
      <LiveSupportButton onPress={onSupport} />
    </YStack>
  );
}
