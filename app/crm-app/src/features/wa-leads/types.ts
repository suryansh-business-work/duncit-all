import type { ResultOf } from '@graphql-typed-document-node/core';
import type { WaFilterFacet } from '@duncit/utils';

import type {
  CrmAppUserLeadFacetsDocument,
  CrmAppUserLeadInsightDocument,
  CrmAppUserLeadsDocument,
} from '@/graphql/userLeads';
import type {
  CrmAppWaBroadcastsDocument,
  CrmAppWaPreviewBroadcastDocument,
  CrmAppWaRecipientsDocument,
} from '@/graphql/waBroadcasts';

export type LeadRowData = ResultOf<typeof CrmAppUserLeadsDocument>['waUserLeads']['items'][number];
export type FacetValue = ResultOf<
  typeof CrmAppUserLeadFacetsDocument
>['waLeadFacets']['cities'][number];
export type LeadFacets = Readonly<Record<WaFilterFacet, readonly FacetValue[]>>;
export type LeadInsight = ResultOf<typeof CrmAppUserLeadInsightDocument>['waAiLeadInsight'];
export type BroadcastRowData = ResultOf<
  typeof CrmAppWaBroadcastsDocument
>['waBroadcasts']['items'][number];
export type RecipientRowData = ResultOf<
  typeof CrmAppWaRecipientsDocument
>['waBroadcastRecipients']['items'][number];
export type BroadcastPreview = ResultOf<
  typeof CrmAppWaPreviewBroadcastDocument
>['waPreviewBroadcast'];

/** Values already used on other leads, offered while typing. */
export interface LeadSuggestions {
  cities: string[];
  areas: string[];
  states: string[];
  userTypes: string[];
  languages: string[];
  tags: string[];
}
