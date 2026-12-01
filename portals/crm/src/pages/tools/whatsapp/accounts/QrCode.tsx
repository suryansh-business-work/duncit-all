import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

interface Props {
  qr: string | undefined;
  /** Beside the spinner until a QR arrives (an account linked before usually needs none). */
  waitingText: string;
}

const QR_SIZE = 240;

/** The QR to scan, or a spinner until the gateway hands one over. */
export default function QrCode({ qr, waitingText }: Readonly<Props>) {
  const { t } = useTranslation();
  if (qr) return <Box component="img" src={qr} alt={t('crm.tools.whatsappQr')} sx={{ width: QR_SIZE, height: QR_SIZE, borderRadius: 2 }} />;
  return (
    <Stack
      role="status"
      spacing={1.5}
      sx={{ width: QR_SIZE, height: QR_SIZE, p: 2, alignItems: 'center', justifyContent: 'center', border: 1, borderColor: 'divider', borderRadius: 2 }}
    >
      <CircularProgress size={28} />
      <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
        {waitingText}
      </Typography>
    </Stack>
  );
}
