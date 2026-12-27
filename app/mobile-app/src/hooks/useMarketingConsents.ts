import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';
import type { MarketingChannel } from '@duncit/utils';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import type { MarketingChannel as MarketingChannelInput } from '@/generated/graphql/graphql';
import {
  MobileMarketingConsentsDocument,
  MobileSetMarketingConsentDocument,
} from '@/graphql/marketing-consent';
import { graphqlRequest } from '@/services/graphql.client';

export type MarketingConsent = ResultOf<
  typeof MobileMarketingConsentsDocument
>['myMarketingConsents'][number];

/** Offers and news: where this person stands on each channel, and their answer to one. RN twin of mWeb's hook. */
export function useMarketingConsents() {
  const [consents, setConsents] = useState<MarketingConsent[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState<MarketingChannel | null>(null);
  const [attempt, setAttempt] = useState(0);
  useRefreshRegistration(useCallback(() => setAttempt((value) => value + 1), []));

  useEffect(() => {
    let active = true;
    graphqlRequest(MobileMarketingConsentsDocument, undefined, { auth: true })
      .then((data) => active && setConsents(data.myMarketingConsents))
      .catch((error: unknown) => logs.mobileApp.error('useMarketingConsents', 'load', { error }))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [attempt]);

  const answer = useCallback(async (channel: MarketingChannel, agreed: boolean) => {
    setBusy(channel);
    setSaveFailed(false);
    try {
      const data = await graphqlRequest(
        MobileSetMarketingConsentDocument,
        { channel: channel as MarketingChannelInput, agreed },
        { auth: true },
      );
      setConsents(data.setMyMarketingConsent);
    } catch (error) {
      setSaveFailed(true);
      logs.mobileApp.error('useMarketingConsents', 'save', { error, channel, agreed });
    } finally {
      setBusy(null);
    }
  }, []);

  return { consents, isLoading, saveFailed, busy, answer };
}
