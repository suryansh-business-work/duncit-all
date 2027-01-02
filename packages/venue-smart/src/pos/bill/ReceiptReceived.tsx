import { Box, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { softGround } from '../../common/phone';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';

/** The app's head of a paid bill's receipt: the tick on its soft disc over what came in. Never printed. */
export default function ReceiptReceived({ paidPaise, symbol }: Readonly<{ paidPaise: number; symbol: string }>) {
  const { t } = useVenueSmartCopy();
  return (
    <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center' }} data-no-print>
      <Box aria-hidden sx={{ width: (theme) => theme.spacing(9), height: (theme) => theme.spacing(9), borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: softGround }}>
        <CheckCircleIcon color="success" sx={{ fontSize: (theme) => theme.spacing(6) }} />
      </Box>
      <Typography variant="h5" component="p" sx={{ fontWeight: 800 }} data-testid="pos-receipt-received">
        {t('venueSmartPos.receipt.received', { vars: { amount: showPaise(paidPaise, symbol) } })}
      </Typography>
    </Stack>
  );
}
