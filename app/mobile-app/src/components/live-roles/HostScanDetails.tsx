import { Text, YStack } from 'tamagui';
import { spacing, typography } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';
import type { LivePod } from '@/utils/live-roles';

import { LiveContactRow } from './LiveContactRow';
import { LiveSupportButton } from './LiveSupportButton';

/** What the host needs at the door, above the scanner: the count and who to ring. */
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
        fontSize={typography.size.title}
        fontWeight="700"
        color="$color"
      >
        {t('mweb.liveRoles.presentCount', {
          vars: { present: pod.attended_count, total: pod.guest_count },
        })}
      </Text>
      <LiveContactRow
        testID="live-club-admin"
        caption={t('mweb.liveRoles.clubAdmin')}
        contact={pod.club_admin}
      />
      <LiveSupportButton onPress={onSupport} />
    </YStack>
  );
}
