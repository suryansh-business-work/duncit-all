import { Box, Stack, Typography } from '@mui/material';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import LiveContactRow from './LiveContactRow';
import { livePlace, type LivePod } from './liveRoleGroups';

function Figure({ testId, value, label }: Readonly<{ testId: string; value: number; label: string }>) {
  return (
    <Box data-testid={testId} sx={{ flex: 1, textAlign: 'center', p: `${spacing.md}px`, borderRadius: `${radii.lg}px`, bgcolor: 'action.hover' }}>
      <Typography sx={{ fontSize: typography.size.title, fontWeight: 700 }}>{value}</Typography>
      <Typography sx={{ fontSize: typography.size.hint, color: 'text.secondary' }}>{label}</Typography>
    </Box>
  );
}

/** Who is booked in, by name. */
function GuestNames({ names }: Readonly<{ names: string[] }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="live-guests" sx={{ gap: `${spacing.xs}px` }}>
      <Typography component="h3" sx={{ fontSize: typography.size.sectionHeader, fontWeight: 600, color: 'text.secondary' }}>
        {t('mweb.liveRoles.guestList')}
      </Typography>
      {names.length === 0 ? (
        <Typography sx={{ fontSize: typography.size.hint, color: 'text.secondary' }}>{t('mweb.liveRoles.noGuests')}</Typography>
      ) : (
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {names.map((name, position) => (
            // Two guests may share a name, so the place in the list is part of the key.
            <Typography component="li" key={`${position}-${name}`} sx={{ fontSize: typography.size.body, py: `${spacing.xs}px`, overflowWrap: 'anywhere' }}>
              {name}
            </Typography>
          ))}
        </Box>
      )}
    </Stack>
  );
}

/**
 * One live pod as the venue or the club admin sees it: when and where, how many
 * have arrived, and who to ring. No orders, prices or money here.
 */
export default function LiveEventDetail({ role, pod }: Readonly<{ role: 'venue' | 'clubAdmin'; pod: LivePod }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const venue = role === 'venue';
  return (
    <Stack data-testid="live-event-detail" sx={{ gap: `${spacing.lg}px` }}>
      <Typography sx={{ fontSize: typography.size.hint, color: 'text.secondary' }}>
        {[formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ')}
      </Typography>
      <Stack direction="row" sx={{ gap: `${spacing.md}px` }}>
        <Figure testId="live-arrived" value={pod.attended_count} label={t('mweb.liveRoles.arrived')} />
        <Figure testId="live-guest-count" value={pod.guest_count} label={t('mweb.liveRoles.guests')} />
      </Stack>
      <LiveContactRow testId="live-host" caption={t('mweb.liveRoles.host')} contact={pod.host} />
      {venue ? (
        <>
          <LiveContactRow testId="live-club-admin" caption={t('mweb.liveRoles.clubAdmin')} contact={pod.club_admin} />
          <GuestNames names={pod.guest_names ?? []} />
        </>
      ) : (
        <LiveContactRow testId="live-venue" caption={t('mweb.liveRoles.venue')} contact={pod.venue} />
      )}
    </Stack>
  );
}
