import { Box, Typography } from '@mui/material';
import { spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import LiveBar from './LiveBar';
import LiveContactRow from './LiveContactRow';
import LiveGuestNames from './LiveGuestNames';
import LiveGuestsCard from './LiveGuestsCard';
import type { LivePod } from './liveRoleGroups';
import { LIVE_CARD_SX, liveText } from './liveStyles';

/** What the club admin reads about arrivals: the count, how full it is and who is booked. */
function ArrivedCard({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ ...LIVE_CARD_SX, display: 'flex', flexDirection: 'column', gap: `${spacing.md}px`, p: `${spacing.lg}px` }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: `${spacing.sm}px` }}>
        <Typography
          component="span"
          data-testid="live-arrived"
          sx={liveText(typography.size.title * 1.5, typography.weight.extrabold)}
        >
          {pod.attended_count}
        </Typography>
        <Typography
          component="span"
          data-testid="live-guest-count"
          sx={liveText(typography.size.hint, typography.weight.bold, 'text.secondary')}
        >
          {t('mweb.liveRoles.ofGuestsArrived', { vars: { total: pod.guest_count } })}
        </Typography>
      </Box>
      <LiveBar value={pod.attended_count} total={pod.guest_count} />
      <LiveGuestNames names={pod.guest_names} />
    </Box>
  );
}

/**
 * One live pod as the venue or the club admin sees it: who to ring and who has
 * arrived. No orders, prices or money here.
 */
export default function LiveEventDetail({ role, pod }: Readonly<{ role: 'venue' | 'clubAdmin'; pod: LivePod }>) {
  const { t } = useTranslation();
  const venue = role === 'venue';
  return (
    <Box data-testid="live-event-detail" sx={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
      <LiveContactRow boxed testId="live-host" caption={t('mweb.liveRoles.host')} contact={pod.host} />
      {venue ? (
        <LiveContactRow boxed testId="live-club-admin" caption={t('mweb.liveRoles.clubAdmin')} contact={pod.club_admin} />
      ) : (
        <LiveContactRow boxed testId="live-venue" caption={t('mweb.liveRoles.venue')} contact={pod.venue} />
      )}
      {venue ? <LiveGuestsCard pod={pod} /> : <ArrivedCard pod={pod} />}
    </Box>
  );
}
