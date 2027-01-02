import { Box, Stack, Typography } from '@mui/material';
import { light, radii, spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../../i18n/useTranslation';

const NOTCH_SX = {
  position: 'absolute',
  top: -12,
  width: 24,
  height: 24,
  borderRadius: '50%',
  bgcolor: 'background.default',
} as const;

/** The tear-off under a coming booking: the code the door scans. */
export default function BookingTicketStub({ qr, seats }: Readonly<{ qr: string; seats: number }>) {
  const { t } = useTranslation();
  const admits =
    seats > 1 ? t('mweb.podHistory.ticketForSeats', { vars: { count: seats } }) : t('mweb.podHistory.ticketForOne');
  return (
    <>
      <Box
        aria-hidden
        sx={{
          position: 'relative',
          borderTop: '2px dashed',
          borderColor: 'divider',
          mx: `-${spacing.card}px`,
          my: '18px',
        }}
      >
        <Box sx={{ ...NOTCH_SX, left: -12 }} />
        <Box sx={{ ...NOTCH_SX, right: -12 }} />
      </Box>
      <Stack direction="row" data-testid="ph-ticket-stub" sx={{ gap: '18px', alignItems: 'center' }}>
        {/* Dark on light in every theme: a scanner reads nothing else reliably. */}
        <Box
          component="img"
          src={qr}
          alt={t('mweb.podHistory.showAtVenue')}
          sx={{
            width: 130,
            height: 130,
            flexShrink: 0,
            borderRadius: `${radii.xs}px`,
            bgcolor: light.surface,
          }}
        />
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: 16, mb: '4px' }}>{t('mweb.podHistory.showAtVenue')}</Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{admits}</Typography>
        </Box>
      </Stack>
    </>
  );
}
