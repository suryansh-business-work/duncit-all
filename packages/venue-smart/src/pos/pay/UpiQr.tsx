import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { CHECK_UPI } from '../pos.mutations';
import type { PosPayment } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { posErrorCode } from '../shared/errors';
import { useSmartHost } from '../../common/host';
import { showPaise } from '../shared/money';

/** How often the counter asks; the server asks Razorpay at most this often per payment (POS_UPI_RECHECK_MS). */
export const UPI_POLL_MS = 3_000;

type UpiState = 'waiting' | 'paid' | 'failed' | 'timeout';

interface Props {
  orderId: string;
  payment: PosPayment;
  symbol: string;
  /** Paid: the dialog moves on. */
  onPaid: () => void;
  /** Back to the amount, for a new QR. */
  onNewQr: () => void;
}

/** The QR closes at `qr_close_by`; past it the counter stops asking. */
const closed = (payment: PosPayment) => payment.qr_close_by !== null && Date.parse(payment.qr_close_by) <= Date.now();

/** The server's word on the payment as the QR's state: paid or failed when it says so, else waiting until the QR closes. */
function stateOf(status: PosPayment['status'] | undefined, payment: PosPayment): UpiState {
  if (status === 'CONFIRMED') return 'paid';
  if (status === 'FAILED') return 'failed';
  return closed(payment) ? 'timeout' : 'waiting';
}

/**
 * A UPI QR on screen. It is PAID only when the server's check says so —
 * asked every few seconds while this is open (and never again once it
 * closes), then a plain failed or timed-out state with a way to check again or
 * show a new QR.
 */
export default function UpiQr({ orderId, payment, symbol, onPaid, onNewQr }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const [check] = useMutation(CHECK_UPI);
  const [state, setState] = useState<UpiState>('waiting');
  const [checkFailed, setCheckFailed] = useState(false);
  const asking = useRef(false);

  /** One check; null while another is still on its way. */
  const ask = useCallback(async (): Promise<UpiState | null> => {
    if (asking.current) return null;
    asking.current = true;
    const next = await check({ variables: { input: { order_id: orderId, payment_id: payment.id } } }).then(
      (answer) => {
        setCheckFailed(false);
        return stateOf(answer.data?.checkVenuePosUpiPayment.payment?.status, payment);
      },
      (error: unknown) => {
        logger.warn('venue-smart-pos', 'upi.check', { code: posErrorCode(error) });
        setCheckFailed(true);
        return stateOf(undefined, payment);
      },
    );
    asking.current = false;
    return next;
  }, [check, orderId, payment, logger]);
  const askNow = useCallback(() => {
    const next = ask().then((answer) => {
      if (!answer) return;
      setState(answer);
      // Said here, not from an effect: the paid bill settles the dialog, which takes this QR off screen at once.
      if (answer === 'paid') {
        notifySuccess(t('venueSmartWebPos.pay.upiPaid'));
        onPaid();
      }
    });
    fireAndForget(next, logger, 'venue-smart', 'upi.check');
  }, [ask, logger, t, onPaid]);

  useEffect(() => {
    if (state !== 'waiting') return undefined;
    const timer = globalThis.setInterval(askNow, UPI_POLL_MS);
    return () => globalThis.clearInterval(timer);
  }, [state, askNow]);

  const amount = showPaise(payment.amount_paise, symbol);
  return (
    <Stack spacing={2} sx={{ alignItems: 'center' }} data-testid="upi-qr">
      <Typography>{t('venueSmartWebPos.pay.upiScan', { vars: { amount } })}</Typography>
      {payment.qr_image_url && state === 'waiting' ? (
        <Box component="img" src={payment.qr_image_url} alt={t('venueSmartWebPos.pay.upiQrAlt', { vars: { amount } })} sx={{ width: (theme) => theme.spacing(30), maxWidth: '100%' }} />
      ) : null}
      <Box role="status" aria-live="polite" sx={{ width: '100%' }}>
        {state === 'waiting' ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress size={16} aria-hidden />
            <Typography variant="body2">{t('venueSmartWebPos.pay.upiWaiting')}</Typography>
          </Stack>
        ) : null}
        {checkFailed && state === 'waiting' ? <Alert severity="warning">{t('venueSmartWebPos.pay.upiCheckFailed')}</Alert> : null}
        {state === 'failed' ? <Alert severity="error">{t('venueSmartWebPos.pay.upiFailed')}</Alert> : null}
        {state === 'timeout' ? <Alert severity="warning">{t('venueSmartWebPos.pay.upiTimeout')}</Alert> : null}
      </Box>
      {state === 'failed' || state === 'timeout' ? (
        <Stack direction="row" spacing={1}>
          {state === 'timeout' ? (
            <DuncitButton onClick={askNow} data-testid="upi-check-again">
              {t('venueSmartWebPos.pay.upiCheckAgain')}
            </DuncitButton>
          ) : null}
          <DuncitButton variant="contained" onClick={onNewQr} data-testid="upi-new-qr">
            {t('venueSmartWebPos.pay.upiNewQr')}
          </DuncitButton>
        </Stack>
      ) : null}
    </Stack>
  );
}
