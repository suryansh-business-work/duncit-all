import { useCallback, useMemo } from 'react';

import { useSelection } from '@/features/wa/useSelection';
import { useWaTable } from '@/features/wa/useWaTable';
import type { WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppWhatsappContactsDocument } from '@/graphql/whatsappGenerator';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { ContactFilters } from './contactFilters';
import type { ContactRowData } from './types';
import { useRefreshAfterExtraction } from './useRefreshAfterExtraction';

/** Everyone extracted from WhatsApp: searched, filtered and sorted on the server, page by page, with a selection. */
export function useContacts(filters: ContactFilters) {
  const { t } = useTranslation();
  const { scope } = filters;
  const { controls, set, order } = useWaTable();
  const query = useMemo<WaPageInput>(
    () => ({ ...set, ...scope, filters: [...set.filters, ...scope.filters] }),
    [set, scope],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waContacts } = await gqlRequest(CrmAppWhatsappContactsDocument, {
        input: { ...query, ...order, page, page_size: pageSize },
      });
      return { rows: waContacts.items, total: waContacts.total };
    },
    [query, order],
  );
  const list = usePagedSearch<ContactRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WhatsAppUsers',
  });
  useRefreshAfterExtraction(list.refresh);
  const picked = useSelection(query, list.total);
  return { controls, list, picked, fetchPage };
}
