import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import {
  checkoutPaymentFacts,
  checkoutPaymentNotes,
  checkoutRefunds,
  formatMoney,
  refundCopy,
} from '@duncit/utils';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import type { OrderRefund } from '../pod-history-page/productOrders';
import type { CheckoutPayment } from './checkout.queries';
import CheckoutInvoiceButton from './CheckoutInvoiceButton';
import type { PodShopReturn } from './podShopReturns.queries';

interface Props {
  /** The checkout's shipments whose refunds to list. */
  orders: ReadonlyArray<{ id: string; order_no: string; refund: OrderRefund }>;
  returns: readonly PodShopReturn[];
  payment: CheckoutPayment | null | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** Offer the payment's invoice here — off where the page already does. */
  withInvoice?: boolean;
}

/**
 * The money behind one checkout: what was paid, how, under which reference, the
 * refunds recorded against it and its invoice. Native twin:
 * components/orders-history/CheckoutPaymentSummary.
 */
export default function CheckoutPaymentSummary({ orders, returns, payment, loading, failed, onRetry, withInvoice }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  const money = (amount: number) => formatMoney(amount, { symbol: payment?.currency_symbol });
  const refunds = checkoutRefunds(orders, returns);

  return (
    <Stack spacing={0.75} data-testid="checkout-payment">
      <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
        {t('mweb.podShopOrders.checkoutTitle')}
      </Typography>
      {failed && !payment && (
        <Alert
          severity="warning"
          data-testid="checkout-payment-error"
          action={
            <DuncitButton color="inherit" size="small" data-testid="checkout-payment-retry" onClick={onRetry}>
              {t('mweb.ordersHistory.retry')}
            </DuncitButton>
          }
        >
          {t('mweb.podShopOrders.paymentLoadFailed')}
        </Alert>
      )}
      {loading && !payment && (
        <Typography variant="body2" role="status" sx={{ color: 'text.secondary' }} data-testid="checkout-payment-loading">
          {t('mweb.podShopOrders.paymentLoading')}
        </Typography>
      )}
      {payment && (
        <>
          <Stack component="dl" spacing={0.5} sx={{ m: 0 }}>
            {checkoutPaymentFacts(payment, money, formatDateTime).map((fact) => (
              <Stack key={fact.id} direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(fact.labelKey)}
                </Typography>
                <Typography
                  component="dd"
                  variant="body2"
                  data-testid={`checkout-${fact.id}`}
                  sx={{ m: 0, fontWeight: 600, textAlign: 'right', wordBreak: 'break-word', minWidth: 0 }}
                >
                  {fact.valueKey ? t(fact.valueKey) : fact.value}
                </Typography>
              </Stack>
            ))}
          </Stack>
          {checkoutPaymentNotes(payment).map((key) => (
            <Typography key={key} variant="caption" sx={{ color: 'text.secondary' }}>
              {t(key)}
            </Typography>
          ))}
        </>
      )}
      {refunds.length > 0 && (
        <Stack spacing={0.25} data-testid="checkout-refunds">
          <Typography variant="body2" component="h3" sx={{ fontWeight: 700 }}>
            {t('mweb.podShopOrders.refunds')}
          </Typography>
          {refunds.map((entry) =>
            refundCopy(entry.refund, money, formatDate).map((line) => (
              <Typography key={`${entry.id}-${line.key}`} variant="caption">
                {`${t(entry.label.key, { vars: entry.label.vars })}: ${t(line.key, { vars: line.vars })}`}
              </Typography>
            )),
          )}
        </Stack>
      )}
      {withInvoice && payment?.invoice_no && orders.length > 0 && (
        <CheckoutInvoiceButton order={{ ...orders[0], payment_id: payment.id }} />
      )}
    </Stack>
  );
}
