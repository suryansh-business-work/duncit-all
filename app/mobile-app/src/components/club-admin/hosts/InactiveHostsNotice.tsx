import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { ClubHostsSummary } from '@/hooks/useClubHosts';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * The notice above the hosts: how many have gone quiet and what to do about
 * it. Counted over EVERY host of the club (the summary query), not the page on
 * screen. Says so plainly when nobody needs a call; nothing for a club with no
 * hosts. The twin of the console's InactiveHostsAlert (rule 27).
 */
export function InactiveHostsNotice({ summary }: Readonly<{ summary: ClubHostsSummary }>) {
  const { t } = useTranslation();
  if (summary.host_count === 0) return null;
  if (summary.inactive_count === 0) {
    return (
      <SurfaceCard testID="club-hosts-all-active" borderWidth={1} borderColor="$success">
        <Text fontSize={13.5} color="$success">
          {t('clubAdmin.hosts.allActive', { vars: { days: summary.inactivity_days } })}
        </Text>
      </SurfaceCard>
    );
  }
  return (
    <SurfaceCard testID="club-hosts-inactive-alert" gap={6} borderWidth={1} borderColor="$warning">
      <Text role="alert" fontSize={14} fontWeight="700" color="$warning">
        {t('clubAdmin.hosts.inactiveTitle', {
          count: summary.inactive_count,
          vars: { days: summary.inactivity_days },
        })}
      </Text>
      <Text fontSize={13} color="$color">
        {t('clubAdmin.hosts.inactiveBody')}
      </Text>
    </SurfaceCard>
  );
}
