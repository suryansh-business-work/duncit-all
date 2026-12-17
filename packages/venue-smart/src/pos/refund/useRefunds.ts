import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import type { RefundMethods, RefundValues } from '../forms/refund';
import { APPROVE_REFUND, REJECT_REFUND, REQUEST_REFUND } from '../pos.mutations';
import type { PosOrder, PosRefund } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { paiseOf } from '../shared/moneyRules';
import { usePosWrite } from '../shared/usePosWrite';

/** What may still be refunded: paid, less what was refunded or is already asked for. */
export const refundablePaise = (order: PosOrder): number => Math.max(0, order.paid_paise - order.refunded_paise - order.refund_requested_paise);

/** Where the money can go back: the guest's UPI when a UPI payment came in, else the till. */
export const refundMethods = (order: PosOrder): RefundMethods => {
  const hadUpi = order.payments.some((payment) => payment.method === 'UPI' && payment.status === 'CONFIRMED');
  return hadUpi ? ['ORIGINAL_UPI', 'CASH_DRAWER'] : ['CASH_DRAWER'];
};

/**
 * Refunds on a bill: asked for (it waits for a manager), approved (the owner
 * needs no PIN; a register asks for one), or turned down. Asking is one action
 * with one operation id, so a retry never asks twice.
 */
export function useRefunds(order: PosOrder, onStale: () => void) {
  const { t } = useVenueSmartCopy();
  const write = usePosWrite(onStale);
  const [request] = useMutation(REQUEST_REFUND);
  const [approve] = useMutation(APPROVE_REFUND);
  const [reject] = useMutation(REJECT_REFUND);

  return {
    busy: write.busy,
    approval: write.approval,
    request: async (values: RefundValues) => {
      const done = await write.run(`refund:${order.id}`, (opId) =>
        request({
          variables: {
            input: {
              order_id: order.id,
              client_op_id: opId,
              amount_paise: paiseOf(values.amount),
              method: values.method,
              reason: values.reason.trim(),
            },
          },
        }),
      );
      if (done) notifySuccess(t('venueSmartWebPos.refund.requested'));
      return done !== null;
    },
    approve: async (refund: PosRefund) => {
      const done = await write.run(`approve:${refund.id}`, (_opId, approval) => approve({ variables: { input: { order_id: order.id, refund_id: refund.id, approval } } }));
      if (done) notifySuccess(t('venueSmartWebPos.refund.approved'));
    },
    reject: async (refund: PosRefund, reason: string) => {
      const done = await write.run(`reject:${refund.id}`, () => reject({ variables: { input: { order_id: order.id, refund_id: refund.id, reason } } }));
      if (done) notifySuccess(t('venueSmartWebPos.refund.rejected'));
      return done !== null;
    },
  };
}
