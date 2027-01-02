import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing, typography } from '@duncit/auth-tokens';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { livePlace, type LivePod } from '@/utils/live-roles';

import { LiveContactRow } from './LiveContactRow';

function Figure({
  testID,
  value,
  label,
}: Readonly<{ testID: string; value: number; label: string }>) {
  return (
    <YStack
      testID={testID}
      flex={1}
      alignItems="center"
      padding={spacing.md}
      borderRadius={radii.lg}
      backgroundColor="$soft"
    >
      <Text fontSize={typography.size.title} fontWeight="700" color="$color">
        {value}
      </Text>
      <Text fontSize={typography.size.hint} color="$muted">
        {label}
      </Text>
    </YStack>
  );
}

/** Who is booked in, by name. */
function GuestNames({ names }: Readonly<{ names: string[] }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={spacing.xs} testID="live-guests">
      <Text role="heading" fontSize={typography.size.hint} fontWeight="600" color="$muted">
        {t('mweb.liveRoles.guestList')}
      </Text>
      {names.length === 0 ? (
        <Text fontSize={typography.size.hint} color="$muted">
          {t('mweb.liveRoles.noGuests')}
        </Text>
      ) : (
        names.map((name, index) => (
          // Two guests may share a name, so the place in the list is part of the key.
          <Text key={`${index}-${name}`} fontSize={typography.size.body} color="$color">
            {name}
          </Text>
        ))
      )}
    </YStack>
  );
}

/**
 * One live pod as the venue or the club admin sees it: when and where, how many
 * have arrived, and who to ring. No orders, prices or money here.
 */
export function LiveEventDetail({
  role,
  pod,
}: Readonly<{ role: 'venue' | 'clubAdmin'; pod: LivePod }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const venue = role === 'venue';
  return (
    <YStack gap={spacing.lg} testID="live-event-detail">
      <Text fontSize={typography.size.hint} color="$muted">
        {[formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ')}
      </Text>
      <XStack gap={spacing.md}>
        <Figure
          testID="live-arrived"
          value={pod.attended_count}
          label={t('mweb.liveRoles.arrived')}
        />
        <Figure
          testID="live-guest-count"
          value={pod.guest_count}
          label={t('mweb.liveRoles.guests')}
        />
      </XStack>
      <LiveContactRow testID="live-host" caption={t('mweb.liveRoles.host')} contact={pod.host} />
      {venue ? (
        <LiveContactRow
          testID="live-club-admin"
          caption={t('mweb.liveRoles.clubAdmin')}
          contact={pod.club_admin}
        />
      ) : (
        <LiveContactRow
          testID="live-venue"
          caption={t('mweb.liveRoles.venue')}
          contact={pod.venue}
        />
      )}
      {venue ? <GuestNames names={pod.guest_names ?? []} /> : null}
    </YStack>
  );
}
