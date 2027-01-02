import { Box, Typography } from '@mui/material';
import { spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import LiveBar from './LiveBar';
import LiveContactRow from './LiveContactRow';
import LiveGuestNames from './LiveGuestNames';
import LiveSupportButton from './LiveSupportButton';
import type { LivePod } from './liveRoleGroups';
import { liveText } from './liveStyles';

/** What the host needs at the door, under the scanner: the count, who is booked and who to ring. */
export default function HostScanDetails({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <Box data-testid="live-host-details" sx={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
      <Typography
        data-testid="live-host-present"
        role="status"
        sx={liveText(typography.size.title * 1.5, typography.weight.extrabold)}
      >
        {pod.attended_count}
        <Typography
          component="span"
          sx={liveText(typography.size.body, typography.weight.semibold, 'text.secondary')}
        >
          {` ${t('mweb.liveRoles.ofPresent', { vars: { total: pod.guest_count } })}`}
        </Typography>
      </Typography>
      <LiveBar value={pod.attended_count} total={pod.guest_count} />
      <LiveGuestNames names={pod.guest_names} />
      <Box sx={{ borderTop: 1, borderColor: 'divider', pt: `${spacing.md}px` }}>
        <LiveContactRow testId="live-club-admin" caption={t('mweb.liveRoles.clubAdmin')} contact={pod.club_admin} />
      </Box>
      <LiveSupportButton pod={pod} />
    </Box>
  );
}
