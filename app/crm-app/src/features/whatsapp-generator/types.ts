import type { ResultOf } from '@graphql-typed-document-node/core';

import type {
  CrmAppWhatsappAddToLeadsDocument,
  CrmAppWhatsappCommunitiesDocument,
  CrmAppWhatsappContactDocument,
  CrmAppWhatsappContactsDocument,
  CrmAppWhatsappGroupsDocument,
} from '@/graphql/whatsappGenerator';

export type ContactRowData = ResultOf<
  typeof CrmAppWhatsappContactsDocument
>['waContacts']['items'][number];
export type ContactDetail = NonNullable<
  ResultOf<typeof CrmAppWhatsappContactDocument>['waContact']
>;
export type GroupRowData = ResultOf<
  typeof CrmAppWhatsappGroupsDocument
>['waGroups']['items'][number];
export type CommunityRowData = ResultOf<
  typeof CrmAppWhatsappCommunitiesDocument
>['waCommunities']['items'][number];
export type AddLeadsResult = ResultOf<
  typeof CrmAppWhatsappAddToLeadsDocument
>['waAddContactsToLeads'];
