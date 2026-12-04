import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { returnDecisionNote, type ReturnDecision, type ReturnDecisionValues } from '@duncit/forms/schemas';
import { BRAND_RETURN_DECISION_DONE, BRAND_RETURN_STEP_DONE, brandReturnNotice, parseApiError, type BrandReturnStep } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { DeskNoticeValue } from '../brand-studio-shared/DeskNotice';
import { useDeskTable } from '../brand-studio-shared/useDeskTable';
import {
  APPROVE_BRAND_RETURN,
  BRAND_RETURNS_TABLE,
  MARK_BRAND_RETURN_RECEIVED,
  REFUND_BRAND_RETURN,
  REJECT_BRAND_RETURN,
  RETRY_BRAND_RETURN_PICKUP,
  RETRY_BRAND_RETURN_REFUND,
  type BrandReturn,
} from './queries';

export type ReturnStep = BrandReturnStep;
type Busy = ReturnDecision | ReturnStep;

/**
 * Product Returns: the returns a page at a time, the one open, and each step
 * on it. Every answer replaces the row (the cache holds it by id) and the open
 * return; a refund the gateway refused is said as a failure. Native twin:
 * hooks/useBrandReturns.
 */
export function useBrandReturns() {
  const { t } = useTranslation();
  const table = useDeskTable({ document: BRAND_RETURNS_TABLE, pageOf: (data) => data.podShopReturnsTable, sortBy: 'created_at' });
  const [selected, setSelected] = useState<BrandReturn | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const [approve] = useMutation(APPROVE_BRAND_RETURN);
  const [reject] = useMutation(REJECT_BRAND_RETURN);
  const [retryPickup] = useMutation(RETRY_BRAND_RETURN_PICKUP);
  const [received] = useMutation(MARK_BRAND_RETURN_RECEIVED);
  const [refund] = useMutation(REFUND_BRAND_RETURN);
  const [retryRefund] = useMutation(RETRY_BRAND_RETURN_REFUND);

  const decisions: Readonly<Record<ReturnDecision, (id: string, values: ReturnDecisionValues) => Promise<BrandReturn | undefined>>> = {
    approve: async (id, values) => (await approve({ variables: { id, note: returnDecisionNote('approve', values) } })).data?.approvePodShopReturn,
    reject: async (id, values) => (await reject({ variables: { id, note: returnDecisionNote('reject', values) } })).data?.rejectPodShopReturn,
  };
  const steps: Readonly<Record<ReturnStep, (id: string) => Promise<BrandReturn | undefined>>> = {
    retryPickup: async (id) => (await retryPickup({ variables: { id } })).data?.retryPodShopReturnPickup,
    received: async (id) => (await received({ variables: { id } })).data?.markPodShopReturnReceived,
    refund: async (id) => (await refund({ variables: { id } })).data?.refundPodShopReturn,
    retryRefund: async (id) => (await retryRefund({ variables: { id } })).data?.retryPodShopReturnRefund,
  };

  const run = async (action: Busy, send: () => Promise<BrandReturn | undefined>, done: string) => {
    setBusy(action);
    setNotice(null);
    try {
      const next = await send();
      if (!next) throw new Error(t('mweb.brandOrders.actionFailed'));
      setSelected(next);
      setNotice(brandReturnNotice(t, action, next, done));
      return true;
    } catch (err) {
      setNotice({ tone: 'error', text: parseApiError(err, t('mweb.brandOrders.actionFailed')) });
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
    decide: (decision: ReturnDecision, id: string, values: ReturnDecisionValues) => run(decision, () => decisions[decision](id, values), BRAND_RETURN_DECISION_DONE[decision]),
    step: (action: ReturnStep, id: string) => run(action, () => steps[action](id), BRAND_RETURN_STEP_DONE[action]),
  };
}
