import { Text, YStack } from 'tamagui';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { ClubHostDetail } from '@/hooks/useClubHostDetail';
import { useTranslation } from '@/hooks/useTranslation';
import { HostContactPills } from './HostContactPills';

/**
 * Who the host is and how to reach them — and, when they have gone quiet for
 * longer than Pod Settings' inactivity window, a warning that asks the club
 * admin to get in touch, with the Call / WhatsApp / Email buttons right on it.
 * The twin of the console's HostContactCard (rule 27).
 */
export function HostContactCard({ host }: Readonly<{ host: ClubHostDetail }>) {
  const { t } = useTranslation();
  const hasContact = Boolean(host.phone || host.whatsapp || host.email);
  const warnTitle = host.last_pod_at
    ? t('clubAdmin.hosts.warnTitle', { vars: { name: host.name, days: host.inactivity_days } })
    : t('clubAdmin.hosts.warnNever', { vars: { name: host.name } });

  return (
    <YStack gap={12}>
      {host.is_inactive ? (
        <SurfaceCard
          testID="club-host-inactive-warning"
          gap={8}
          borderWidth={1}
          borderColor="$warning"
        >
          <Text role="alert" fontSize={14} fontWeight="700" color="$warning">
            {warnTitle}
          </Text>
          <Text fontSize={13} color="$color">
            {t('clubAdmin.hosts.warnBody')}
          </Text>
          {hasContact ? (
            <HostContactPills contact={host} testID="club-host-reach" variant="reach" />
          ) : null}
        </SurfaceCard>
      ) : null}
      <YStack gap={8}>
        <GroupLabel title={t('clubAdmin.hosts.contactTitle')} />
        <SurfaceCard testID="club-host-contact-card" gap={10}>
          {hasContact ? (
            <HostContactPills contact={host} testID="club-host-contact" />
          ) : (
            <Text testID="club-host-no-contact" fontSize={13} color="$muted">
              {t('clubAdmin.hosts.noContact')}
            </Text>
          )}
        </SurfaceCard>
      </YStack>
    </YStack>
  );
}
