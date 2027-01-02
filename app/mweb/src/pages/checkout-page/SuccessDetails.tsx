import { Box, Divider, Stack, Typography } from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import GoogleIcon from '@mui/icons-material/Google';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { DuncitButton } from '@duncit/buttons';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import { formatMoney } from './checkoutMath';
import { AMOUNT_SX, LONG_VALUE_SX } from '../../utils/lineSx';
import RollingNumber from '../../components/motion/RollingNumber';

/** One label · value line of the receipt card. */
export function SuccessRow({ label, value, bold, mono, testId }: Readonly<{ label: string; value: string; bold?: boolean; mono?: boolean; testId?: string }>) {
  return (
    <Stack data-testid={testId} direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
      <Typography variant="body2" sx={{ color: bold ? 'text.primary' : 'text.secondary', fontWeight: bold ? 700 : 500 }}>
        {label}
      </Typography>
      <Typography
        variant={bold ? 'subtitle1' : 'body2'}
        sx={[{ fontWeight: bold ? 700 : 600 }, mono ? { ...LONG_VALUE_SX, fontFamily: 'monospace' } : AMOUNT_SX]}
      >
        {/* Only the amount paid is bold: its digits roll. */}
        {bold ? <RollingNumber value={value} /> : value}
      </Typography>
    </Stack>
  );
}

/** The payment fields the receipt prints. */
interface ReceiptPayment {
  total: number;
  currency_symbol: string;
  payment_id: string;
  invoice_no?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  /** Frozen on the payment at checkout; absent or 0 when no Smart Incentive applied. */
  smart_incentive_amount?: number | null;
}

/** The receipt card: what was paid, when, the ids — and the Smart Incentive
 * the booking got, when it got one. */
export function SuccessReceiptCard({ payment }: Readonly<{ payment: ReceiptPayment }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const paidAt = payment.paid_at ?? payment.created_at;
  const smartIncentive = Number(payment.smart_incentive_amount) || 0;
  return (
    <Box sx={{ ...SURFACE_SX, p: 2, textAlign: 'left' }}>
      <Stack spacing={1} divider={<Divider flexItem />}>
        <SuccessRow label={t('mweb.checkout.amountPaid')} value={formatMoney(payment.currency_symbol, payment.total)} bold />
        {smartIncentive > 0 && (
          <SuccessRow
            testId="checkout-success-smart-incentive"
            label={t('mweb.smartIncentive.checkoutSaved')}
            value={`− ${formatMoney(payment.currency_symbol, smartIncentive)}`}
          />
        )}
        {paidAt && <SuccessRow label={t('mweb.checkout.paidOn')} value={formatDateTime(paidAt)} />}
        <SuccessRow label={t('mweb.checkout.paymentId')} value={payment.payment_id} mono />
        {payment.invoice_no && <SuccessRow label={t('mweb.checkout.invoiceLabel')} value={payment.invoice_no} mono />}
      </Stack>
    </Box>
  );
}

interface PodProps {
  title: string;
  when: string;
  /** Venue charges payable at the door, already formatted — empty when none. */
  venueNote: string | null;
  /** Signed .pkpass link; null hides the Apple Wallet button. */
  appleWalletUrl: string | null;
  /** Google's save link; null hides the Google Wallet button. */
  googleWalletUrl: string | null;
}

/** The booked pod on the confirmation: what and when, the add-to-wallet
 * buttons that are set up, and the venue charges still to be paid at the door. */
export function SuccessPodCard({ title, when, venueNote, appleWalletUrl, googleWalletUrl }: Readonly<PodProps>) {
  const { t } = useTranslation();
  const hasWallet = Boolean(appleWalletUrl || googleWalletUrl);
  return (
    <Box data-testid="confirmation-pod" sx={{ ...SURFACE_SX, p: 2, textAlign: 'left' }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box
            sx={{
              width: 36,
              height: 36,
              flexShrink: 0,
              borderRadius: '50%',
              bgcolor: 'action.hover',
              color: 'secondary.main',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <EventAvailableIcon fontSize="small" />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600 }}>{title}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>{when}</Typography>
          </Box>
        </Stack>
        {hasWallet && (
          <>
            <Divider />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              {appleWalletUrl && (
                // Same tab: Safari hands a pkpass straight to Wallet's add sheet.
                <DuncitButton
                  component="a"
                  href={appleWalletUrl}
                  data-testid="success-pod-apple-wallet"
                  fullWidth
                  variant="outlined"
                  startIcon={<AppleIcon />}
                >
                  {t('mweb.checkout.appleWallet')}
                </DuncitButton>
              )}
              {googleWalletUrl && (
                <DuncitButton
                  component="a"
                  href={googleWalletUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="success-pod-google-wallet"
                  fullWidth
                  variant="outlined"
                  startIcon={<GoogleIcon />}
                >
                  {t('mweb.checkout.googleWallet')}
                </DuncitButton>
              )}
            </Stack>
          </>
        )}
        {venueNote && (
          <Stack data-testid="success-venue-note" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <StorefrontIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {venueNote}
            </Typography>
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
