import type { ResultOf } from '@graphql-typed-document-node/core';

import { BrandingAppearanceDocument } from '@/graphql/brandingAppearance';
import { graphqlRequest } from '@/services/graphql.client';
import { createQueryStore } from './create-query-store';

export type BrandingAppearanceData = ResultOf<typeof BrandingAppearanceDocument>;

/** The redesign's Branding fields, fetched once per session (an older server leaves it empty). */
export const useBrandingAppearanceStore = createQueryStore<BrandingAppearanceData>(() =>
  graphqlRequest(BrandingAppearanceDocument),
);
