import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { logs } from '@duncit/logs';
import { asksForMarketingAnswer } from '@duncit/utils';

import { MobileMarketingConsentsDocument } from '@/graphql/marketing-consent';
import { graphqlRequest } from '@/services/graphql.client';
import { getItem, setItem } from '@/services/secure-storage';

const dismissedKey = (userId: string) => `duncit.marketing_ask_dismissed.${userId}`;

/** Closed on this phone already, or nothing left to answer. */
async function shouldAsk(userId: string): Promise<boolean> {
  if ((await getItem(dismissedKey(userId))) === '1') return false;
  const data = await graphqlRequest(MobileMarketingConsentsDocument, undefined, { auth: true });
  return asksForMarketingAnswer(data?.myMarketingConsents);
}

/**
 * Whether to ask this member for a yes or no to offers and news. Read again each
 * time Home is shown, so the banner is gone once they have answered.
 */
export function useMarketingAsk(userId: string) {
  const [asking, setAsking] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      shouldAsk(userId)
        .then((value) => active && setAsking(value))
        .catch((error: unknown) => logs.mobileApp.warn('useMarketingAsk', 'load', { error }));
      return () => {
        active = false;
      };
    }, [userId]),
  );

  const close = useCallback(() => {
    setAsking(false);
    setItem(dismissedKey(userId), '1').catch((error: unknown) => {
      logs.mobileApp.warn('useMarketingAsk', 'save', { error });
    });
  }, [userId]);

  return { visible: asking, close };
}
