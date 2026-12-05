import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { useTranslation } from '@duncit/app-settings';

/** The QR's side, in theme spacing units. */
const QR_UNITS = 30;
const qrSide = (theme: Theme) => theme.spacing(QR_UNITS);

/** The QR to scan, or a spinner with what is happening until the gateway hands one over. */
export default function LinkQr({ qr, waitingText }: Readonly<{ qr: string | null; waitingText: string }>) {
  const { t } = useTranslation();
  if (qr) return <Box component="img" src={qr} alt={t('agents.whatsappBots.link.qrAlt')} sx={{ width: qrSide, height: qrSide, borderRadius: 2 }} />;
  return (
    <Stack
      role="status"
      spacing={1.5}
      sx={{ width: qrSide, height: qrSide, p: 2, alignItems: 'center', justifyContent: 'center', border: 1, borderColor: 'divider', borderRadius: 2 }}
    >
      <CircularProgress size={28} aria-hidden />
      <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
        {waitingText}
      </Typography>
    </Stack>
  );
}
