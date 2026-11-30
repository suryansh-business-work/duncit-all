import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import {
  COMMISSION_OFFER,
  CREATE_COMMISSION_OFFER,
  DELETE_COMMISSION_OFFER,
  SET_COMMISSION_OFFER_STATUS,
  UPDATE_COMMISSION_OFFER,
  type CommissionOffer,
  type CommissionOfferInput,
  type OfferStatus,
} from '../queries';

/** The server says exactly why a write was refused; the fallback is for a dropped connection. */
const messageOf = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

/**
 * Everything a campaign's page does with the campaign itself: load it (none
 * when creating), save it, publish, pause, resume or end it, and delete a
 * draft. Each refusal is shown in the form, where it happened.
 */
export function useOfferEditor(id: string | null, listPath: string) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const offer = useQuery<{ commissionOffer: CommissionOffer }>(COMMISSION_OFFER, {
    variables: { id },
    skip: !id,
    fetchPolicy: 'cache-and-network',
  });
  const [create, creating] = useMutation<{ createCommissionOffer: CommissionOffer }>(CREATE_COMMISSION_OFFER);
  const [update, updating] = useMutation(UPDATE_COMMISSION_OFFER);
  const [setStatus, moving] = useMutation(SET_COMMISSION_OFFER_STATUS);
  const [remove, removing] = useMutation(DELETE_COMMISSION_OFFER);

  /** Runs a write, says it worked, and answers whether it did. */
  const attempt = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    setError(null);
    try {
      await action();
      notifySuccess(done);
      return true;
    } catch (e) {
      setError(messageOf(e, t('loyalty.commissionOffers.saveError')));
      return false;
    }
  };

  const save = async (input: CommissionOfferInput) => {
    if (id) {
      await attempt(() => update({ variables: { id, input } }), t('loyalty.commissionOffers.saved'));
      return;
    }
    await attempt(async () => {
      const res = await create({ variables: { input } });
      const newId = res.data?.createCommissionOffer.id;
      if (newId) navigate(`/commission-offers/${newId}`, { replace: true });
    }, t('loyalty.commissionOffers.created'));
  };

  const moveTo = (status: OfferStatus, done: string) => attempt(() => setStatus({ variables: { id, status } }), done);

  const removeDraft = async () => {
    if (await attempt(() => remove({ variables: { id } }), t('loyalty.commissionOffers.deleted'))) navigate(listPath, { replace: true });
  };

  return {
    offer: offer.data?.commissionOffer ?? null,
    loading: offer.loading,
    loadError: offer.error,
    refetch: offer.refetch,
    saving: creating.loading || updating.loading,
    acting: moving.loading || removing.loading,
    error,
    save,
    moveTo,
    removeDraft,
  };
}
