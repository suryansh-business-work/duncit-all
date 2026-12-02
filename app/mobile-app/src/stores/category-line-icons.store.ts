import type { ResultOf } from '@graphql-typed-document-node/core';

import { CategoryLineIconsDocument } from '@/graphql/categoryLineIcons';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from './create-query-store';

export type CategoryLineIconsData = ResultOf<typeof CategoryLineIconsDocument>;

/** The category line icons, fetched once per session (errors leave it empty). */
export const useCategoryLineIconsStore = createQueryStore<CategoryLineIconsData>(() =>
  graphqlRequest(CategoryLineIconsDocument),
);
