import { MyHiddenVenueOptionsDocument } from '@/graphql/venue-features';
import { graphqlRequest } from '@/services/graphql.client';

import { createQueryStore } from './create-query-store';

/**
 * The Venue Studio options this owner switched off on Choose features. One
 * store, so a switch moved there leaves the Studio menu and its search at once.
 */
export const useHiddenVenueOptionsStore = createQueryStore<string[]>(async () => {
  const res = await graphqlRequest(MyHiddenVenueOptionsDocument, undefined, { auth: true });
  return res.myHiddenVenueOptions;
});
