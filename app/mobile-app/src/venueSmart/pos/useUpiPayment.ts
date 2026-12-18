import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import {
  VenuePosPaymentStatus,
  type VsPosBillFragment,
  type VsPosPaymentResultFragment,
} from '@/generated/graphql/graphql';
import { errorCode } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { VsPosCheckUpiDocument, VsPosStartUpiDocument } from './mutations';
import { POS_LOG } from './posErrors';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

/** How often a waiting QR is asked about: the server's own floor (POS_UPI_RECHECK_MS). */
export const UPI_CHECK_MS = 3_000;

export type UpiPayment = NonNullable<VsPosPaymentResultFragment['payment']>;

interface Options {
  bill: VsPosBillFragment;
  amount: number;
  /** The items this payment is for, when splitting by item. */
  lineIds?: string[];
  /** A QR already waiting on the bill, to show and check again. */
  paymentId?: string;
  /** The server says the money is in. */
  onPaid: (order: VsPosBillFragment) => void;
}

/**
 * A UPI QR for this amount and its answer. It is paid only when the server
 * says CONFIRMED; until then it is asked every few seconds (and on Check now).
 * Try again on a QR that closed makes a new one with a new op id; a start
 * that failed is asked again with the same op id, so it never makes two.
 */
export function useUpiPayment({ bill, amount, lineIds, paymentId, onPaid }: Options) {
  const request = usePosRequest();
  const write = usePosWrite('upiStart');
  const [payment, setPayment] = useState<UpiPayment | null>(
    () => bill.payments.find((item) => item.id === paymentId) ?? null,
  );
  const [checkFailed, setCheckFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const paid = useRef(onPaid);
  useEffect(() => {
    paid.current = onPaid;
  });

  const take = useCallback((result: VsPosPaymentResultFragment) => {
    if (result.payment?.status === VenuePosPaymentStatus.Confirmed) paid.current(result.order);
    setPayment(result.payment ?? null);
  }, []);

  const { run } = write;
  /** Asks for this attempt's QR. The same attempt keeps its op id, so asking again never makes a second QR. */
  const start = useCallback(
    (at: number) =>
      run(
        `upi:${bill.id}:${amount}:${String(lineIds)}:${at}`,
        (opId) =>
          request(VsPosStartUpiDocument, {
            input: {
              order_id: bill.id,
              client_op_id: opId,
              amount_paise: amount,
              line_ids: lineIds,
            },
          }),
        (data) => take(data.startVenuePosUpiPayment),
      ),
    [run, request, bill.id, amount, lineIds, take],
  );
  /** The attempt whose QR was asked for: each attempt asks once, whatever re-renders. */
  const started = useRef<number | null>(null);
  useEffect(() => {
    // A QR already waiting is shown first; Try again still makes a new one.
    if ((paymentId && attempt === 0) || started.current === attempt) return;
    started.current = attempt;
    fireAndForget(start(attempt));
  }, [paymentId, attempt, start]);

  const waitingId = payment?.status === VenuePosPaymentStatus.Pending ? payment.id : null;
  const check = useCallback(
    async (id: string) => {
      try {
        take(
          (await request(VsPosCheckUpiDocument, { input: { order_id: bill.id, payment_id: id } }))
            .checkVenuePosUpiPayment,
        );
        setCheckFailed(false);
      } catch (error: unknown) {
        setCheckFailed(true);
        logs.mobileApp.warn(POS_LOG, 'upiCheck', { code: errorCode(error) });
      }
    },
    [request, bill.id, take],
  );

  useEffect(() => {
    if (!waitingId) return undefined;
    const timer = setInterval(() => fireAndForget(check(waitingId)), UPI_CHECK_MS);
    return () => clearInterval(timer);
  }, [waitingId, check]);

  const checkNow = waitingId ? () => fireAndForget(check(waitingId)) : null;
  return {
    payment,
    starting: write.busy !== null,
    startError: write.error,
    checkFailed,
    checkNow,
    // A start that failed is asked again as the same attempt; a QR that closed gets a new one.
    retry: () => {
      if (write.error) fireAndForget(start(attempt));
      else setAttempt((n) => n + 1);
    },
  };
}
