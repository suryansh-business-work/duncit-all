import { useCallback, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import type { MarketingChannel } from '@duncit/utils';
import { MY_MARKETING_CONSENTS, SET_MY_MARKETING_CONSENT, type MarketingConsent } from './queries';

/** Offers and news: where this person stands on each channel, and their answer to one. */
export function useMarketingConsents() {
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState<MarketingChannel | null>(null);
  const { data, loading } = useQuery<{ myMarketingConsents: MarketingConsent[] }>(MY_MARKETING_CONSENTS, {
    fetchPolicy: 'cache-and-network',
  });
  const [save] = useMutation<{ setMyMarketingConsent: MarketingConsent[] }>(SET_MY_MARKETING_CONSENT, {
    update: (cache, { data: saved }) =>
      cache.writeQuery({
        query: MY_MARKETING_CONSENTS,
        data: { myMarketingConsents: saved?.setMyMarketingConsent },
      }),
  });

  const answer = useCallback(
    async (channel: MarketingChannel, agreed: boolean) => {
      setBusy(channel);
      setSaveFailed(false);
      try {
        await save({ variables: { channel, agreed } });
      } catch (error) {
        setSaveFailed(true);
        logs.mWeb.error('useMarketingConsents', 'save', { error, channel, agreed });
      } finally {
        setBusy(null);
      }
    },
    [save],
  );

  const consents = data?.myMarketingConsents ?? null;
  return { consents, loading: loading && !consents, saveFailed, busy, answer };
}
