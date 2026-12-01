import { useState } from 'react';

import { useServerList } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  CrmAppDeleteServiceOfferedDocument,
  CrmAppServicesOfferedTableDocument,
} from '@/graphql/servicesOffered';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import type { ServiceOfferedRow } from './serviceOffered';

/** The server query behind the list, for its change log and bulk delete. */
export const SERVICES_TABLE = 'crmServicesOfferedTable';

const fetchServices = async (query: TableQueryInput) => {
  const { crmServicesOfferedTable } = await gqlRequest(CrmAppServicesOfferedTableDocument, {
    query,
  });
  return { rows: crmServicesOfferedTable.rows, total: crmServicesOfferedTable.total };
};

interface Options {
  label: string;
  columns: readonly ListColumn<ServiceOfferedRow>[];
  saveFailed: string;
}

/**
 * The Services Offered list as the portal's table runs it: every service
 * (inactive ones too), searched, filtered and sorted on the server, read page
 * by page in the server's own order (place, then title) — and deleting one
 * after a confirm.
 */
export function useServicesOffered({ label, columns, saveFailed }: Options) {
  const [removing, setRemoving] = useState<ServiceOfferedRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const list = useServerList<ServiceOfferedRow>({
    id: 'crm-services-offered',
    label,
    table: SERVICES_TABLE,
    fetchRows: fetchServices,
    columns,
    scope: 'crm-app/ServicesOfferedScreen',
  });

  const askDelete = (row: ServiceOfferedRow | null) => {
    setDeleteError(null);
    setRemoving(row);
  };

  /** Delete the confirmed service and read the list again; a failure stays in the dialog. */
  const confirmDelete = async (row: ServiceOfferedRow) => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await gqlRequest(CrmAppDeleteServiceOfferedDocument, { id: row.id });
      setRemoving(null);
      await list.refresh();
    } catch (err) {
      setDeleteError(errorMessage(err, saveFailed));
    } finally {
      setDeleting(false);
    }
  };

  return { ...list, removing, askDelete, deleting, deleteError, confirmDelete };
}
