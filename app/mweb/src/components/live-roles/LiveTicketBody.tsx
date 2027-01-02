import { useNavigate } from 'react-router';
import { Stack, Typography } from '@mui/material';
import DirectionsIcon from '@mui/icons-material/Directions';
import { DuncitButton } from '@duncit/buttons';
import { spacing, typography } from '@duncit/auth-tokens';
import { mapDirectionsUrl } from '@duncit/utils';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import LiveSupportButton from './LiveSupportButton';
import LiveTicketStatus from './LiveTicketStatus';
import { useLiveTicket } from './useLiveTicket';
import { livePlace, type LivePod } from './liveRoleGroups';

/** The guest's live ticket: the QR, the way there, help, and the booking. */
export default function LiveTicketBody({ pod }: Readonly<{ pod: LivePod }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatTime } = useDateFormat();
  const state = useLiveTicket(pod.pod_id);
  const destination = [pod.venue_name, state.ticket?.venue_address].filter(Boolean).join(', ');
  const membershipId = state.ticket?.membership_id;

  return (
    <Stack data-testid="live-ticket" sx={{ gap: `${spacing.lg}px` }}>
      <Typography sx={{ fontSize: typography.size.hint, color: 'text.secondary', textAlign: 'center' }}>
        {[formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ')}
      </Typography>
      <LiveTicketStatus state={state} />
      <Stack sx={{ gap: `${spacing.sm}px` }}>
        {destination && (
          <DuncitButton
            data-testid="live-directions"
            variant="contained"
            fullWidth
            href={mapDirectionsUrl(destination)}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<DirectionsIcon />}
            sx={{ minHeight: 44 }}
          >
            {t('mweb.liveRoles.directions')}
          </DuncitButton>
        )}
        <LiveSupportButton pod={pod} label="mweb.liveRoles.needHelp" />
        <DuncitButton
          data-testid="live-history"
          variant="text"
          fullWidth
          onClick={() => navigate(membershipId ? `/pod-history/${membershipId}` : '/pod-history')}
          sx={{ minHeight: 44 }}
        >
          {t('mweb.liveRoles.viewInHistory')}
        </DuncitButton>
      </Stack>
      <Typography data-testid="live-name-note" sx={{ fontSize: typography.size.min, color: 'text.secondary', textAlign: 'center' }}>
        {t('mweb.liveRoles.nameNote')}
      </Typography>
    </Stack>
  );
}
