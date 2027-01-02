import { Stack, Typography } from '@mui/material';
import { spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import LiveContactRow from './LiveContactRow';
import LiveSupportButton from './LiveSupportButton';
import type { LivePod } from './liveRoleGroups';

/** What the host needs at the door, above the scanner: the count and who to ring. */
export default function HostScanDetails({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="live-host-details" sx={{ gap: `${spacing.md}px` }}>
      <Typography data-testid="live-host-present" role="status" sx={{ fontSize: typography.size.title, fontWeight: 700 }}>
        {t('mweb.liveRoles.presentCount', { vars: { present: pod.attended_count, total: pod.guest_count } })}
      </Typography>
      <LiveContactRow testId="live-club-admin" caption={t('mweb.liveRoles.clubAdmin')} contact={pod.club_admin} />
      <LiveSupportButton pod={pod} label="mweb.liveRoles.raiseTicket" />
    </Stack>
  );
}
