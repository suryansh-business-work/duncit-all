import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import {
  returnDecisionNote,
  type ReturnDecision,
  type ReturnDecisionValues,
} from '@duncit/forms/schemas';
import {
  BRAND_RETURN_DECISION_DONE,
  BRAND_RETURN_STEP_DONE,
  brandReturnNotice,
  type BrandReturnStep,
} from '@duncit/utils';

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
export type ReturnStep = BrandReturnStep;

/** Each one-tap step's mutation, answering with the return. */
const STEPS: Readonly<Record<ReturnStep, (id: string) => Promise<BrandReturn>>> = {
  retryPickup: async (id) =>
    (await graphqlRequest(RetryBrandReturnPickupDocument, { id }, { auth: true }))
      .retryPodShopReturnPickup,
  received: async (id) =>
    (await graphqlRequest(MarkBrandReturnReceivedDocument, { id }, { auth: true }))
      .markPodShopReturnReceived,
  refund: async (id) =>
    (await graphqlRequest(RefundBrandReturnDocument, { id }, { auth: true })).refundPodShopReturn,
  retryRefund: async (id) =>
    (await graphqlRequest(RetryBrandReturnRefundDocument, { id }, { auth: true }))
      .retryPodShopReturnRefund,
};

/** Each decision's mutation, with the note the partner typed (a rejection always has one). */
const DECISIONS: Readonly<
  Record<ReturnDecision, (id: string, values: ReturnDecisionValues) => Promise<BrandReturn>>
> = {
  approve: async (id, values) =>
    (
      await graphqlRequest(
        ApproveBrandReturnDocument,
        { id, note: returnDecisionNote('approve', values) },
        { auth: true },
      )
    ).approvePodShopReturn,
  reject: async (id, values) =>
    (
      await graphqlRequest(
        RejectBrandReturnDocument,
        { id, note: returnDecisionNote('reject', values) },
        { auth: true },
      )
    ).rejectPodShopReturn,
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

  /** Opens a return in the sheet, clearing the last notice. */
  const open = (row: BrandReturn) => {
    setNotice(null);
    setSelected(row);
  };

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
      setNotice(brandReturnNotice(t, action, next, done));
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
    open,
    close: () => setSelected(null),
    decide: (decision: ReturnDecision, id: string, values: ReturnDecisionValues) =>
      run(decision, () => DECISIONS[decision](id, values), BRAND_RETURN_DECISION_DONE[decision]),
    step: (action: ReturnStep, id: string) =>
      run(action, () => STEPS[action](id), BRAND_RETURN_STEP_DONE[action]),
  };
}
