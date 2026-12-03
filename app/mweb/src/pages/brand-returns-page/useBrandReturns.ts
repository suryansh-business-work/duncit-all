import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { returnDecisionNote, type ReturnDecision, type ReturnDecisionValues } from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';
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

export type ReturnStep = 'retryPickup' | 'received' | 'refund' | 'retryRefund';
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

  const steps: Readonly<Record<ReturnStep, { send: (id: string) => Promise<BrandReturn | undefined>; done: string }>> = {
    retryPickup: { send: async (id) => (await retryPickup({ variables: { id } })).data?.retryPodShopReturnPickup, done: 'partners.returns.pickupRetried' },
    received: { send: async (id) => (await received({ variables: { id } })).data?.markPodShopReturnReceived, done: 'partners.returns.markedReceived' },
    refund: { send: async (id) => (await refund({ variables: { id } })).data?.refundPodShopReturn, done: 'partners.returns.refundSent' },
    retryRefund: { send: async (id) => (await retryRefund({ variables: { id } })).data?.retryPodShopReturnRefund, done: 'partners.returns.refundSent' },
  };

  const run = async (action: Busy, send: () => Promise<BrandReturn | undefined>, done: string) => {
    setBusy(action);
    setNotice(null);
    try {
      const next = await send();
      if (!next) throw new Error(t('mweb.brandOrders.actionFailed'));
      setSelected(next);
      const refused = (action === 'refund' || action === 'retryRefund') && next.refund.status === 'FAILED';
      setNotice(
        refused
          ? { tone: 'error', text: t('partners.returns.refundFailed', { vars: { error: next.refund.error ?? '' } }) }
          : { tone: 'success', text: t(done) },
      );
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
    decide: (decision: ReturnDecision, id: string, values: ReturnDecisionValues) =>
      decision === 'reject'
        ? run(decision, async () => (await reject({ variables: { id, note: returnDecisionNote(decision, values) } })).data?.rejectPodShopReturn, 'partners.returns.rejected')
        : run(decision, async () => (await approve({ variables: { id, note: returnDecisionNote(decision, values) } })).data?.approvePodShopReturn, 'partners.returns.approved'),
    step: (action: ReturnStep, id: string) => run(action, () => steps[action].send(id), steps[action].done),
  };
}
