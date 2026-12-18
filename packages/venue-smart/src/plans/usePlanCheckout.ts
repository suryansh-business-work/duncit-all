import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTheme } from '@mui/material';
import { notify, notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { openRazorpayCheckout, type RazorpaySignature } from '@duncit/ui';
import { parseApiError, type VenuePlanKey } from '@duncit/utils';
import { usePlanCopy } from './copy';
import { CONFIRM_VENUE_PLAN, START_VENUE_PLAN } from './plans.documents';

interface Options {
  venueId: string;
  logger: LevelFns;
  /** The payment sheet is about to open: our own dialog must be gone, or it keeps pulling the focus out of the sheet. */
  onSheet: () => void;
  /** The venue's plan may have moved: read it again. */
  onSettled: () => void;
}

/**
 * Paying for a plan online. The server opens the order and the server decides
 * when the plan starts: what the sheet reports only asks it to look. When the
 * answer is lost on the way the money may well be in, so the owner is told to
 * wait, never to pay again.
 */
export function usePlanCheckout({ venueId, logger, onSheet, onSettled }: Readonly<Options>) {
  const { t } = usePlanCopy();
  const { palette } = useTheme();
  const [busy, setBusy] = useState(false);
  const [start] = useMutation(START_VENUE_PLAN);
  const [confirm] = useMutation(CONFIRM_VENUE_PLAN);

  const finish = () => {
    setBusy(false);
    onSettled();
  };

  const confirmPaid = async (purchaseId: string, plan: string, paid: RazorpaySignature) => {
    // Nothing back means nothing known: the money is still being confirmed.
    let status: string | undefined;
    try {
      const { data } = await confirm({
        variables: { input: { purchase_id: purchaseId, razorpay_payment_id: paid.razorpay_payment_id, razorpay_signature: paid.razorpay_signature } },
      });
      status = data?.confirmVenuePlanPurchase.status;
    } catch (error) {
      logger.error('venue-plan', 'confirm', { error });
    }
    if (status === 'PAID') notifySuccess(t('venuePlans.checkout.done', { vars: { plan } }));
    else notify(t(status === 'REVIEW' ? 'venuePlans.checkout.review' : 'venuePlans.checkout.waiting'), 'info');
    finish();
  };

  const pay = async (plan: Exclude<VenuePlanKey, 'FREE'>) => {
    const name = t(`venuePlans.plans.${plan}.name`);
    setBusy(true);
    try {
      const { data } = await start({ variables: { input: { venue_id: venueId, plan } } });
      const order = data?.startVenuePlanPurchase;
      if (!order) throw new Error('startVenuePlanPurchase answered without an order');
      onSheet();
      await openRazorpayCheckout(
        {
          key_id: order.razorpay_key_id,
          order_id: order.razorpay_order_id,
          amount: order.amount_paise,
          currency: order.currency,
          name: 'Duncit',
          description: t('venuePlans.checkout.sheetDescription', { vars: { plan: name } }),
          prefill_contact: '',
        },
        {
          onSuccess: (paid) => fireAndForget(confirmPaid(order.purchase.id, name, paid), logger, 'venue-plan', 'confirm'),
          onFailure: (error) => {
            if (error) notifyError(error.description || t('venuePlans.checkout.failed'));
            else notify(t('venuePlans.checkout.cancelled'), 'info');
            finish();
          },
        },
        palette.primary.main,
      );
    } catch (error) {
      notifyError(parseApiError(error, t('venuePlans.checkout.failed')));
      logger.error('venue-plan', 'start', { error });
      finish();
    }
  };

  return { busy, pay };
}
