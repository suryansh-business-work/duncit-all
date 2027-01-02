import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { MobileLoyaltyTeaserDocument } from '@/graphql/loyalty-teaser';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from './create-query-store';

export type LoyaltyTeaserData = ResultOf<typeof MobileLoyaltyTeaserDocument>;

/** Asked once a session: the menu reads it every time it opens. */
export const useLoyaltyTeaserStore = createQueryStore<LoyaltyTeaserData>(async () => {
  try {
    return await graphqlRequest(MobileLoyaltyTeaserDocument, undefined, { auth: true });
  } catch (error) {
    // The card then keeps its ordinary line, so only the log says why.
    logs.mobileApp.error('loyalty-teaser', 'fetch', { error });
    throw error;
  }
});
