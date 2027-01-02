import { Box, CircularProgress, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { DuncitButton } from '@duncit/buttons';
import { light, radii, spacing, typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { useLiveTicket } from './useLiveTicket';
import { liveButtonSx, liveText } from './liveStyles';

const QR_SIZE = 190;
const TICK_DISC = 76;

const NOTE_SX = { ...liveText(typography.size.hint, typography.weight.regular, 'text.secondary'), textAlign: 'center' } as const;

const COLUMN_SX = { display: 'flex', flexDirection: 'column', alignItems: 'center' } as const;

/** The middle of the ticket sheet: the QR until the door has scanned it, then the checked-in mark. */
export default function LiveTicketStatus({ state }: Readonly<{ state: ReturnType<typeof useLiveTicket> }>) {
  const { t } = useTranslation();
  const { ticket, isLoading, failed, checkedIn, retry } = state;

  if (checkedIn) {
    return (
      <Box role="status" data-testid="live-ticket-checked-in" sx={{ ...COLUMN_SX, gap: `${spacing.md}px` }}>
        <Box
          aria-hidden
          sx={{
            width: TICK_DISC,
            height: TICK_DISC,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'success.main',
            color: 'success.contrastText',
          }}
        >
          <CheckIcon sx={{ fontSize: 40 }} />
        </Box>
        <Typography sx={liveText(typography.size.title, typography.weight.extrabold, 'success.main')}>
          {t('mweb.liveRoles.checkedIn')}
        </Typography>
      </Box>
    );
  }
  if (isLoading) {
    return (
      <Box data-testid="live-ticket-loading" sx={{ ...COLUMN_SX, p: `${spacing.xl}px` }}>
        <CircularProgress size={20} aria-label={t('mweb.a11y.loading')} />
      </Box>
    );
  }
  if (failed) {
    return (
      <Box data-testid="live-ticket-failed" sx={{ ...COLUMN_SX, gap: `${spacing.md}px` }}>
        <Typography role="alert" sx={{ ...NOTE_SX, color: 'error.main' }}>
          {t('mweb.liveRoles.ticketFailed')}
        </Typography>
        <DuncitButton data-testid="live-ticket-retry" variant="outlined" onClick={retry} sx={liveButtonSx('sm', radii.pill)}>
          {t('mweb.liveRoles.retry')}
        </DuncitButton>
      </Box>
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
    <Box sx={{ ...COLUMN_SX, gap: `${spacing.sm}px` }}>
      {/* Dark on light in every theme: a scanner reads nothing else reliably. */}
      <Box
        component="img"
        data-testid="live-ticket-qr"
        src={ticket.qr_token_image}
        alt={t('mweb.liveRoles.qrLabel', { vars: { code: ticket.ticket_code } })}
        sx={{ width: QR_SIZE, height: QR_SIZE, maxWidth: '100%', borderRadius: `${radii.xs}px`, bgcolor: light.surface }}
      />
      <Typography sx={liveText(typography.size.body, typography.weight.bold)}>{ticket.ticket_code}</Typography>
      <Typography sx={NOTE_SX}>{t('mweb.liveRoles.showAtDoor')}</Typography>
    </Box>
  );
}
