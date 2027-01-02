import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { DuncitButton } from '@duncit/buttons';
import { light, radii, spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { useLiveTicket } from './useLiveTicket';

const QR_SIZE = 220;

const NOTE_SX = { fontSize: typography.size.hint, color: 'text.secondary', textAlign: 'center' } as const;

/** The middle of the ticket sheet: the QR until the door has scanned it, then the checked-in mark. */
export default function LiveTicketStatus({ state }: Readonly<{ state: ReturnType<typeof useLiveTicket> }>) {
  const { t } = useTranslation();
  const { ticket, isLoading, failed, checkedIn, retry } = state;

  if (checkedIn) {
    return (
      <Stack role="status" data-testid="live-ticket-checked-in" sx={{ alignItems: 'center', gap: `${spacing.sm}px` }}>
        <CheckCircleIcon aria-hidden sx={{ fontSize: 64, color: 'success.main' }} />
        <Typography sx={{ fontSize: typography.size.title, fontWeight: 700 }}>{t('mweb.liveRoles.checkedIn')}</Typography>
      </Stack>
    );
  }
  if (isLoading) {
    return (
      <Stack data-testid="live-ticket-loading" sx={{ alignItems: 'center', py: `${spacing.xl}px` }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }
  if (failed) {
    return (
      <Stack data-testid="live-ticket-failed" sx={{ alignItems: 'center', gap: `${spacing.md}px` }}>
        <Typography role="alert" sx={{ ...NOTE_SX, color: 'error.main' }}>
          {t('mweb.liveRoles.ticketFailed')}
        </Typography>
        <DuncitButton data-testid="live-ticket-retry" variant="outlined" onClick={retry} sx={{ minHeight: 44 }}>
          {t('mweb.liveRoles.retry')}
        </DuncitButton>
      </Stack>
    );
  }
  if (!ticket) {
    return (
      <Typography data-testid="live-ticket-none" sx={NOTE_SX}>
        {t('mweb.liveRoles.noTicket')}
      </Typography>
    );
  }
  return (
    <Stack sx={{ alignItems: 'center', gap: `${spacing.sm}px` }}>
      {/* Dark on light in every theme: a scanner reads nothing else reliably. */}
      <Box
        component="img"
        data-testid="live-ticket-qr"
        src={ticket.qr_token_image}
        alt={t('mweb.liveRoles.qrLabel', { vars: { code: ticket.ticket_code } })}
        sx={{ width: QR_SIZE, height: QR_SIZE, maxWidth: '100%', borderRadius: `${radii.lg}px`, bgcolor: light.surface }}
      />
      <Typography sx={{ fontSize: typography.size.body, fontWeight: 700, letterSpacing: 1 }}>{ticket.ticket_code}</Typography>
      <Typography sx={NOTE_SX}>{t('mweb.liveRoles.showAtDoor')}</Typography>
    </Stack>
  );
}
