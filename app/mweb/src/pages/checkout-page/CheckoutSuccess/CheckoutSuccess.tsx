import { useLazyQuery } from '@apollo/client/react';
import { useTranslation } from '../../../i18n/useTranslation';
import { useState } from 'react';
import { useTicketWalletLinks } from './useTicketWalletLinks';
import { Alert, Box, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { alpha } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import PaymentLottie from '../../../components/PaymentLottie';
import ConfettiOverlay from '../../../components/ConfettiOverlay';
import { RISE_IN_SX } from '../../../components/motion/riseChildren';
import TwoToneHeading from '../../../components/TwoToneHeading';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../../components/PinnedBottomBar';
import { SuccessPodCard, SuccessReceiptCard } from '../SuccessDetails';
import { formatMoney } from '../checkoutMath';
import { parseApiError } from '../../../utils/parseApiError';
import { useDateFormat } from '../../../utils/dateFormat';
import { INVOICE_PDF, MY_TICKET_FOR_POD, TICKET_PDF } from './queries';
import RentalSuccessCard from '../../pod-rent/RentalSuccessCard';

interface Props {
  /** Null for a FREE pod's instant join: nothing was paid, so there is no
   * receipt or invoice — only the pod and its ticket. */
  payment: any;
  pod?: any;
  onHome: () => void;
  onProfile: () => void;
  /** Label for the primary action (defaults to "My Profile"; the product
   * checkout routes to "My orders"). */
  profileLabel?: string;
  /** Finance's rental rule, for the rented-items card: false = the venue keeps deposits. */
  rentalDepositRefundable?: boolean;
}

/** A soft, ink-coloured action: the downloads and the way home. */
const SOFT_SX = { bgcolor: 'action.hover' } as const;

/** The confirmation after a paid checkout — or a free pod's instant join: a
 * calm success mark, the receipt (paid only), the booked pod, the ticket, and
 * what to do next. Native twin: checkout/CheckoutSuccess. */
export default function CheckoutSuccess({ payment, pod, onHome, onProfile, profileLabel, rentalDepositRefundable = true }: Readonly<Props>) {
  const [confetti, setConfetti] = useState(true);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [loadInvoice, { loading: invoiceLoading }] = useLazyQuery<any>(INVOICE_PDF, { fetchPolicy: 'network-only' });
  const [loadTicketForPod] = useLazyQuery<any>(MY_TICKET_FOR_POD, { fetchPolicy: 'network-only' });
  const [loadTicketPdf, { loading: ticketLoading }] = useLazyQuery<any>(TICKET_PDF, { fetchPolicy: 'network-only' });
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const profileAction = profileLabel ?? t('mweb.checkout.myProfile');
  const wallet = useTicketWalletLinks(pod?.id);
  const venueCharges: Array<{ amount: number }> = pod?.place_charges ?? [];
  const venueTotal = venueCharges.reduce((sum, charge) => sum + Number(charge.amount || 0), 0);

  const downloadTicket = async () => {
    setInvoiceError(null);
    try {
      const { data: tData } = await loadTicketForPod({ variables: { podId: pod.id } });
      const ticket = tData?.myEventTicketForPod;
      if (!ticket?.id) throw new Error(t('mweb.checkout.errorTicketNotReady'));
      const { data } = await loadTicketPdf({ variables: { id: ticket.id } });
      const b64 = data?.eventTicketPdfBase64;
      if (!b64) throw new Error(t('mweb.checkout.errorTicketUnavailable'));
      const link = document.createElement('a');
      link.href = `data:application/pdf;base64,${b64}`;
      link.download = `ticket-and-invoice-${ticket.ticket_code}.pdf`;
      link.click();
    } catch (error) {
      setInvoiceError(parseApiError(error));
    }
  };

  const downloadInvoice = async () => {
    setInvoiceError(null);
    try {
      const { data } = await loadInvoice({ variables: { id: payment.id } });
      const b64 = data?.paymentInvoicePdfBase64;
      if (!b64) throw new Error(t('mweb.checkout.errorInvoiceUnavailable'));
      const link = document.createElement('a');
      link.href = `data:application/pdf;base64,${b64}`;
      link.download = `invoice-${String(payment.invoice_no).replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;
      link.click();
    } catch (error) {
      setInvoiceError(parseApiError(error));
    }
  };

  const venueNote = payment && venueTotal > 0
    ? t('mweb.checkout.venueChargesPaid', { vars: { amount: formatMoney(payment.currency_symbol, venueTotal) } })
    : null;

  return (
    <Box
      sx={{ maxWidth: 540, mx: 'auto', minHeight: '100%', display: 'grid', alignItems: 'center', pt: 2, pb: PINNED_BAR_ROOM }}
      data-testid="checkout-success"
    >
      <ConfettiOverlay open={confetti} onClose={() => setConfetti(false)} />
      {/* On the column, not the page: a transform up there would move the confetti. */}
      <Stack spacing={2} sx={{ textAlign: 'center', ...RISE_IN_SX }}>
        <Box
          sx={(theme) => ({
            width: 96,
            height: 96,
            // Stack zeroes its children's margins, so `mx: auto` never centred this: the column centres it.
            alignSelf: 'center',
            borderRadius: '50%',
            bgcolor: alpha(theme.palette.primary.main, 0.12),
            display: 'grid',
            placeItems: 'center',
          })}
        >
          <PaymentLottie variant="success" size={64} brand />
        </Box>
        <Box>
          <Typography variant="body2" data-testid="success-overline" sx={{ color: 'text.secondary' }}>
            {t('mweb.checkout.successOverline')}
          </Typography>
          <TwoToneHeading lead={payment ? t('mweb.checkout.successTitle') : t('mweb.checkout.freeJoinTitle')} align="center" />
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {payment ? t('mweb.checkout.successSubtitle') : t('mweb.checkout.freeJoinSubtitle')}
        </Typography>
        {payment && <SuccessReceiptCard payment={payment} />}
        {payment && <RentalSuccessCard lines={payment.rental_lines} currency={payment.currency_symbol} depositRefundable={rentalDepositRefundable} />}
        {venueNote && (
          <Alert severity="info" data-testid="success-venue-note" sx={{ textAlign: 'left' }}>
            {venueNote}
          </Alert>
        )}
        {pod && (
          <SuccessPodCard
            title={pod.pod_title}
            when={formatDateTime(pod.pod_date_time)}
            appleWalletUrl={wallet.apple_pass_url}
            googleWalletUrl={wallet.google_save_url}
          />
        )}
        {invoiceError && <Alert severity="error" data-testid="invoice-error">{invoiceError}</Alert>}
        <Stack spacing={1}>
          {pod?.id && (
            <DuncitButton
              fullWidth
              size="large"
              color="inherit"
              sx={SOFT_SX}
              startIcon={<DownloadIcon />}
              onClick={downloadTicket}
              disabled={ticketLoading}
              data-testid="download-ticket"
            >
              {/* Nothing paid, no invoice in the file — the button says so. */}
              {payment ? t('mweb.ticket.download') : t('mweb.ticket.downloadTicketOnly')}
            </DuncitButton>
          )}
          {payment && (
            <DuncitButton
              fullWidth
              size="large"
              color="inherit"
              sx={SOFT_SX}
              startIcon={<DownloadIcon />}
              onClick={downloadInvoice}
              disabled={!payment.invoice_no || invoiceLoading}
              data-testid="download-invoice"
            >
              {t('mweb.checkout.downloadInvoice')}
            </DuncitButton>
          )}
          <PinnedBottomBar testId="success-nav">
            <DuncitButton
              color="inherit"
              onClick={onHome}
              sx={{ ...SOFT_SX, minHeight: 48, flexShrink: 0 }}
              data-testid="success-home"
            >
              {t('mweb.checkout.home')}
            </DuncitButton>
            <DuncitButton
              fullWidth
              variant="contained"
              onClick={onProfile}
              sx={{ minHeight: 48 }}
              data-testid="success-profile"
            >
              {profileAction}
            </DuncitButton>
          </PinnedBottomBar>
        </Stack>
      </Stack>
    </Box>
  );
}
