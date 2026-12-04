import type { ResultOf } from '@graphql-typed-document-node/core';

import { CategoryDarkIconsDocument } from '@/graphql/categoryDarkIcons';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from './create-query-store';

export type CategoryDarkIconsData = ResultOf<typeof CategoryDarkIconsDocument>;

/** The categories' dark-mode icons, fetched once per session (errors leave it empty). */
export const useCategoryDarkIconsStore = createQueryStore<CategoryDarkIconsData>(() =>
  graphqlRequest(CategoryDarkIconsDocument),
);
