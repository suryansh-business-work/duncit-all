import type { ResultOf } from '@graphql-typed-document-node/core';
import { crmPickServiceTargets, type CrmServiceTargets } from '@duncit/utils';

import type { CrmAppServicesOfferedTableDocument } from '@/graphql/servicesOffered';

/** One row of the Services Offered list, as the server pages it. */
export type ServiceOfferedRow = ResultOf<
  typeof CrmAppServicesOfferedTableDocument
>['crmServicesOfferedTable']['rows'][number];

/**
 * What the edit screen changes — handed over from the list, as the portal's
 * edit dialog takes its row (the API has no single-service read).
 */
export type EditableService = { id: string; title: string; is_active: boolean } & CrmServiceTargets;

export const toEditableService = (row: ServiceOfferedRow): EditableService => ({
  id: row.id,
  title: row.title,
  is_active: row.is_active,
  ...crmPickServiceTargets(row),
});
