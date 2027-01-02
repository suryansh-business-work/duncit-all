import { useNavigate } from 'react-router';
import { Box, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { mapDirectionsUrl } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import LiveSupportButton from './LiveSupportButton';
import LiveTicketStatus from './LiveTicketStatus';
import { useLiveTicket } from './useLiveTicket';
import type { LivePod } from './liveRoleGroups';
import { INK_OUTLINE_SX, liveButtonSx, liveText } from './liveStyles';

/** The guest's live ticket: the QR, the way there, help, and the booking. */
export default function LiveTicketBody({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useLiveTicket(pod.pod_id);
  const destination = [pod.venue_name, state.ticket?.venue_address].filter(Boolean).join(', ');
  const membershipId = state.ticket?.membership_id;

  return (
    <Box data-testid="live-ticket" sx={{ display: 'flex', flexDirection: 'column', gap: `${spacing.md}px` }}>
      <LiveTicketStatus state={state} />
      {/* Side by side; either takes the row when the other is not offered. */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: `${spacing.sm}px`, '& > *': { flex: 1 } }}>
        {destination && (
          <DuncitButton
            data-testid="live-directions"
            variant="outlined"
            color="inherit"
            href={mapDirectionsUrl(destination)}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ ...liveButtonSx('md', radii.md), ...INK_OUTLINE_SX }}
          >
            {t('mweb.liveRoles.directions')}
          </DuncitButton>
        )}
        <LiveSupportButton pod={pod} labelKey="mweb.liveRoles.needHelp" variant="outline" />
      </Box>
      <DuncitButton
        data-testid="live-history"
        variant="text"
        fullWidth
        onClick={() => navigate(membershipId ? `/pod-history/${membershipId}` : '/pod-history')}
        sx={liveButtonSx('md', radii.pill)}
      >
        {t('mweb.liveRoles.viewInHistory')}
      </DuncitButton>
      <Typography
        data-testid="live-name-note"
        sx={{ ...liveText(typography.size.min, typography.weight.regular, 'text.secondary'), textAlign: 'center' }}
      >
        {t('mweb.liveRoles.nameNote')}
      </Typography>
    </Box>
  );
}
