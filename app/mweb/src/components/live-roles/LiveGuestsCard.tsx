import { Box, Typography } from '@mui/material';
import { spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import LiveGuestNames from './LiveGuestNames';
import type { LivePod } from './liveRoleGroups';
import { LIVE_CARD_SX, liveText } from './liveStyles';

/** What the venue reads about who is coming: the count, how many are in, and their names. */
export default function LiveGuestsCard({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="live-guests"
      sx={{ ...LIVE_CARD_SX, display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px`, p: `${spacing.lg}px` }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: `${spacing.sm}px` }}>
        <Typography
          component="span"
          data-testid="live-guest-count"
          sx={liveText(typography.size.title * 1.5, typography.weight.extrabold)}
        >
          {pod.guest_count}
        </Typography>
        <Typography
          component="span"
          data-testid="live-arrived"
          sx={liveText(typography.size.hint, typography.weight.bold, 'text.secondary')}
        >
          {t('mweb.liveRoles.guestsArrived', { vars: { count: pod.attended_count } })}
        </Typography>
      </Box>
      <LiveGuestNames names={pod.guest_names} />
    </Box>
  );
}
