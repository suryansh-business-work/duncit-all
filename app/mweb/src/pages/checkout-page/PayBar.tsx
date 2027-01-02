import type { ReactNode } from 'react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import { DuncitButton } from '@duncit/buttons';
import { radii, spacing } from '@duncit/auth-tokens';
import type { DeliveryQuoteStatus } from '@duncit/utils';
import { STICKY_BAR_SX } from '../../components/cart/stickyBarSx';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from './checkoutMath';
import DeliveryQuoteNotice, { DELIVERY_QUOTE_NOTICE_ID } from './DeliveryQuoteNotice';

interface Props {
  currency: string;
  total: number;
  effectiveTotal: number;
  error: string | null;
  submitting: boolean;
  /** View only until ordering opens: Pay is shut and says "Coming soon". */
  comingSoon: boolean;
  /** The account still has to prove a contact. */
  blocked: boolean;
  deliveryStatus: DeliveryQuoteStatus;
  onRetryDelivery?: () => void;
  onPay: () => void;
  /** What paying agrees to, said under the button. */
  note?: ReactNode;
  /** No real gateway is configured, so the foot says no money moves. */
  dummyMode?: boolean;
}

/** The pinned foot of a checkout: why Pay cannot go, the button, and what it means. */
export default function PayBar({
  currency,
  total,
  effectiveTotal,
  error,
  submitting,
  comingSoon,
  blocked,
  deliveryStatus,
  onRetryDelivery,
  onPay,
  note,
  dummyMode = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(currency, value);

  return (
    <Box
      data-testid="checkout-pay-bar"
      sx={{ ...STICKY_BAR_SX, bgcolor: 'background.paper', borderRadius: `${radii.lg}px`, boxShadow: 'var(--duncit-card-shadow)', p: `${spacing.md}px` }}
    >
      <Stack spacing={1}>
        {error && <Alert data-testid="checkout-error" severity="error">{error}</Alert>}
        {effectiveTotal < total && (
          <Typography data-testid="payment-details-card-savings" variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
            <s>{money(total)}</s> &nbsp;
            {t('mweb.checkout.youSave', { vars: { amount: money(total - effectiveTotal) } })}
          </Typography>
        )}
        <DeliveryQuoteNotice status={deliveryStatus} onRetry={onRetryDelivery} />
        <DuncitButton
          data-testid="checkout-submit"
          variant="contained"
          size="large"
          startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <LockIcon />}
          onClick={onPay}
          disabled={comingSoon || submitting || total <= 0 || blocked || deliveryStatus !== 'READY'}
          aria-describedby={deliveryStatus === 'READY' ? undefined : DELIVERY_QUOTE_NOTICE_ID}
          sx={{ minHeight: 52 }}
        >
          {submitting && t('mweb.checkout.processing')}
          {!submitting && comingSoon && t('mweb.shop.comingSoon')}
          {!submitting && !comingSoon && t('mweb.checkout.pay', { vars: { amount: money(effectiveTotal) } })}
        </DuncitButton>
        <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary' }}>
          {note} {t(dummyMode ? 'mweb.checkout.dummyGatewayNote' : 'mweb.checkout.razorpayNote')}{' '}
          {t('mweb.checkout.receiptNote')}
        </Typography>
      </Stack>
    </Box>
  );
}
