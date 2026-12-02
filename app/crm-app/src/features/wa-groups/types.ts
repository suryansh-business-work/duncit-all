import type { ResultOf } from '@graphql-typed-document-node/core';

import type { CrmAppWaAdminGroupsDocument } from '@/graphql/waGroupAdmin';

/** One group of a linked number, as the WhatsApp Groups list reads it and hands it to the group's screen. */
export type WaAdminGroup = ResultOf<
  typeof CrmAppWaAdminGroupsDocument
>['waGroups']['items'][number];
