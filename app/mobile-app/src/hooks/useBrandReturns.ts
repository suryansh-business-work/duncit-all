import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import {
  returnDecisionNote,
  type ReturnDecision,
  type ReturnDecisionValues,
} from '@duncit/forms/schemas';

import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  ApproveBrandReturnDocument,
  BrandReturnsTableDocument,
  MarkBrandReturnReceivedDocument,
  RefundBrandReturnDocument,
  RejectBrandReturnDocument,
  RetryBrandReturnPickupDocument,
  RetryBrandReturnRefundDocument,
} from '@/graphql/brand-returns';
import { usePagedTable } from '@/hooks/usePagedTable';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type BrandReturn = ResultOf<
  typeof BrandReturnsTableDocument
>['podShopReturnsTable']['rows'][number];
export type ReturnStep = 'retryPickup' | 'received' | 'refund' | 'retryRefund';

/** Each one-tap step: its mutation (answering with the return) and what success says. */
const STEPS: Readonly<
  Record<ReturnStep, { send: (id: string) => Promise<BrandReturn>; done: string }>
> = {
  retryPickup: {
    send: async (id) =>
      (await graphqlRequest(RetryBrandReturnPickupDocument, { id }, { auth: true }))
        .retryPodShopReturnPickup,
    done: 'partners.returns.pickupRetried',
  },
  received: {
    send: async (id) =>
      (await graphqlRequest(MarkBrandReturnReceivedDocument, { id }, { auth: true }))
        .markPodShopReturnReceived,
    done: 'partners.returns.markedReceived',
  },
  refund: {
    send: async (id) =>
      (await graphqlRequest(RefundBrandReturnDocument, { id }, { auth: true })).refundPodShopReturn,
    done: 'partners.returns.refundSent',
  },
  retryRefund: {
    send: async (id) =>
      (await graphqlRequest(RetryBrandReturnRefundDocument, { id }, { auth: true }))
        .retryPodShopReturnRefund,
    done: 'partners.returns.refundSent',
  },
};

/**
 * Product Returns: the partner's returns, newest first, and the one open in
 * the sheet. Every action answers with the return, which replaces it in the
 * list and the sheet, and leaves a notice. RN twin of the Partner app's
 * ReturnsPage + useReturnActions.
 */
export function useBrandReturns() {
  const { t } = useTranslation();
  const fetchPage = useCallback(async (query: TableQueryInput) => {
    const data = await graphqlRequest(BrandReturnsTableDocument, { query }, { auth: true });
    return data.podShopReturnsTable;
  }, []);
  const table = usePagedTable({
    fetchPage,
    sortBy: 'created_at',
    loadFailed: t('mweb.brandOrders.loadFailed'),
  });
  const [selected, setSelected] = useState<BrandReturn | null>(null);
  const [busy, setBusy] = useState<ReturnDecision | ReturnStep | null>(null);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);

  /** Runs one action; true when the server took it. */
  const run = async (
    action: ReturnDecision | ReturnStep,
    send: () => Promise<BrandReturn>,
    done: string,
  ) => {
    setBusy(action);
    setNotice(null);
    try {
      const next = await send();
      table.replaceRow((row) => row.id === next.id, next);
      setSelected(next);
      // Razorpay can refuse a refund without the mutation failing — the return then carries the error.
      const refused =
        (action === 'refund' || action === 'retryRefund') && next.refund.status === 'FAILED';
      setNotice(
        refused
          ? {
              tone: 'error',
              text: t('partners.returns.refundFailed', { vars: { error: next.refund.error } }),
            }
          : { tone: 'success', text: t(done) },
      );
      return true;
    } catch (err) {
      setNotice({ tone: 'error', text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return {
    ...table,
    selected,
    busy,
    notice,
    open: (row: BrandReturn) => {
      setNotice(null);
      setSelected(row);
    },
    close: () => setSelected(null),
    decide: (decision: ReturnDecision, id: string, values: ReturnDecisionValues) =>
      decision === 'reject'
        ? run(
            decision,
            async () =>
              (
                await graphqlRequest(
                  RejectBrandReturnDocument,
                  { id, note: returnDecisionNote(decision, values) },
                  { auth: true },
                )
              ).rejectPodShopReturn,
            'partners.returns.rejected',
          )
        : run(
            decision,
            async () =>
              (
                await graphqlRequest(
                  ApproveBrandReturnDocument,
                  { id, note: returnDecisionNote(decision, values) },
                  { auth: true },
                )
              ).approvePodShopReturn,
            'partners.returns.approved',
          ),
    step: (action: ReturnStep, id: string) => {
      const { send, done } = STEPS[action];
      return run(action, () => send(id), done);
    },
  };
}
