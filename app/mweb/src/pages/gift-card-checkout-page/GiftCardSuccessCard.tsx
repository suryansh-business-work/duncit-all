import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, Box, Card, Stack, Typography } from '@mui/material';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { DuncitButton } from '@duncit/buttons';
import { downloadBase64File, formatMoney } from '@duncit/utils';
import TwoToneHeading from '../../components/TwoToneHeading';
import { RISE_IN_SX } from '../../components/motion/riseChildren';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutPaymentRow } from '../checkout-page/queries';
import { INVOICE_PDF } from '../checkout-page/CheckoutSuccess/queries';
import { SuccessRow } from '../checkout-page/SuccessDetails';
import IconDisc from '../account-page/IconDisc';
import { useDateFormat } from '../../utils/dateFormat';
import { parseApiError } from '../../utils/parseApiError';

interface GiftCardSuccessCardProps {
  payment: CheckoutPaymentRow;
  gift: boolean;
  recipientEmail: string;
  /** Printed cards: they are printed and sent by courier, tracked in Orders. */
  printed?: boolean;
}

/** A soft, ink-coloured action beside or under the main one. */
const SOFT_SX = { bgcolor: 'action.hover' } as const;

/** Purchase confirmation — emailed cards say to whose inbox; printed cards say
 * they are on their way to being printed and shipped, tracked in Orders. Home
 * and the next place to go are pinned to the foot. */
export default function GiftCardSuccessCard({ payment, gift, recipientEmail, printed = false }: Readonly<GiftCardSuccessCardProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const emailBody = gift
    ? t('mweb.giftCards.successGiftBody', { vars: { email: recipientEmail } })
    : t('mweb.giftCards.successSelfBody');
  const body = printed ? t('mweb.giftCards.successPrintedBody') : emailBody;
  const { formatDateTime } = useDateFormat();
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [loadInvoice, { loading: invoiceLoading }] = useLazyQuery<{ paymentInvoicePdfBase64?: string | null }, { id: string }>(
    INVOICE_PDF,
    { fetchPolicy: 'network-only' },
  );
  const downloadInvoice = async () => {
    setInvoiceError(null);
    try {
      const { data } = await loadInvoice({ variables: { id: payment.id } });
      const base64 = data?.paymentInvoicePdfBase64;
      if (!base64) throw new Error(t('mweb.checkout.errorInvoiceUnavailable'));
      const name = (payment.invoice_no ?? payment.payment_id).replace(/[^A-Za-z0-9_-]+/g, '-');
      downloadBase64File(base64, `invoice-${name}.pdf`, 'application/pdf');
    } catch (error) {
      setInvoiceError(parseApiError(error));
    }
  };
  const openTab = (tab: string) => () => navigate(`/gift-cards?selectedtab=${tab}`, { replace: true });

  return (
    <Stack
      data-testid="gift-card-purchase-success"
      spacing={2.5}
      sx={{ maxWidth: 540, mx: 'auto', pt: 3, pb: PINNED_BAR_ROOM, textAlign: 'center' }}
    >
      <Box role="img" aria-label={t('mweb.paymentLottie.paymentSuccessful')} sx={{ alignSelf: 'center', ...RISE_IN_SX }}>
        <IconDisc size={48}>
          <CardGiftcardRoundedIcon />
        </IconDisc>
      </Box>
      <Stack spacing={1} sx={RISE_IN_SX}>
        <TwoToneHeading lead={t('mweb.giftCards.successTitle')} align="center" />
        <Typography data-testid="gift-card-success-body" variant="body2" sx={{ color: 'text.secondary' }}>
          {body}
        </Typography>
      </Stack>
      <Card sx={{ p: 2, textAlign: 'left', ...RISE_IN_SX }}>
        <Stack spacing={1}>
          <SuccessRow label={t('mweb.checkout.amountPaid')} value={formatMoney(payment.total, { symbol: payment.currency_symbol })} bold />
          <SuccessRow label={t('mweb.checkout.paidOn')} value={formatDateTime(payment.paid_at ?? payment.created_at)} />
          <SuccessRow label={t('mweb.checkout.invoiceLabel')} value={payment.invoice_no ?? '—'} mono />
          <SuccessRow label={t('mweb.checkout.paymentId')} value={payment.payment_id} mono />
        </Stack>
      </Card>
      {invoiceError && (
        <Alert severity="error" data-testid="gift-card-invoice-error">
          {invoiceError}
        </Alert>
      )}
      <DuncitButton
        data-testid="gift-card-download-invoice"
        size="large"
        fullWidth
        color="inherit"
        sx={SOFT_SX}
        startIcon={<DownloadRoundedIcon />}
        onClick={downloadInvoice}
        disabled={invoiceLoading}
      >
        {invoiceLoading ? t('mweb.checkout.preparing') : t('mweb.checkout.downloadInvoice')}
      </DuncitButton>
      {!printed && (
        <DuncitButton data-testid="gift-card-success-orders" size="large" fullWidth color="inherit" sx={SOFT_SX} onClick={openTab('orders')}>
          {t('mweb.giftCards.viewMyOrders')}
        </DuncitButton>
      )}
      <PinnedBottomBar testId="gift-card-success-bar">
        <DuncitButton data-testid="gift-card-success-home" size="large" color="inherit" sx={SOFT_SX} onClick={() => navigate('/')}>
          {t('mweb.checkout.home')}
        </DuncitButton>
        <DuncitButton
          data-testid={printed ? 'gift-card-success-orders' : 'gift-card-success-my-cards'}
          variant="contained"
          size="large"
          fullWidth
          onClick={openTab(printed ? 'orders' : 'mycards')}
        >
          {printed ? t('mweb.giftCards.viewMyOrders') : t('mweb.giftCards.viewMyCards')}
        </DuncitButton>
      </PinnedBottomBar>
    </Stack>
  );
}
