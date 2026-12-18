import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import type { PayValues } from '../forms/pay';
import { RECORD_CARD, RECORD_CASH, START_UPI } from '../pos.mutations';
import type { PosOrder, PosPayment } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import { paiseOf } from '../shared/moneyRules';
import { usePosWrite } from '../shared/usePosWrite';

const REFRESH = { refetchQueries: ['WebPosOrders'] };

/**
 * Taking money on a bill. Each payment is one action with one operation id —
 * a retry after a dropped answer replays the same payment on the server and
 * never takes it twice. Cash answers the change the SERVER worked out; a card
 * is only recorded (the venue's own machine charged it); UPI answers a QR
 * that is paid only once the server says so.
 */
export function usePayments(order: PosOrder, symbol: string) {
  const { t } = useVenueSmartCopy();
  const write = usePosWrite();
  const [cash] = useMutation(RECORD_CASH, REFRESH);
  const [card] = useMutation(RECORD_CARD, REFRESH);
  const [startUpi] = useMutation(START_UPI, REFRESH);
  const amountOf = (values: PayValues) => paiseOf(values.amount);

  return {
    payCash: async (values: PayValues) => {
      const done = await write.run(`cash:${order.id}`, (opId) =>
        cash({ variables: { input: { order_id: order.id, client_op_id: opId, amount_paise: amountOf(values), tendered_paise: paiseOf(values.tendered) } } }),
      );
      const change = done?.data?.recordVenuePosCashPayment.payment?.change_paise ?? 0;
      if (done) notifySuccess(change > 0 ? t('venueSmartWebPos.pay.changeGiven', { vars: { amount: showPaise(change, symbol) } }) : t('venueSmartWebPos.pay.recorded'));
    },
    payCard: async (values: PayValues) => {
      const done = await write.run(`card:${order.id}`, (opId) =>
        card({ variables: { input: { order_id: order.id, client_op_id: opId, amount_paise: amountOf(values), card_reference: values.card_reference.trim() } } }),
      );
      if (done) notifySuccess(t('venueSmartWebPos.pay.recorded'));
    },
    /** Answers the waiting UPI payment, or null when nothing was started (or the bill needed no money). */
    startUpi: async (values: PayValues): Promise<PosPayment | null> => {
      const done = await write.run(`upi:${order.id}`, (opId) =>
        startUpi({ variables: { input: { order_id: order.id, client_op_id: opId, amount_paise: amountOf(values) } } }),
      );
      return done?.data?.startVenuePosUpiPayment.payment ?? null;
    },
  };
}
