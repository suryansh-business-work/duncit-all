import { useCallback, useMemo, useState } from 'react';

import { useSelection } from '@/features/wa/useSelection';
import type { WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppWhatsappContactsDocument } from '@/graphql/whatsappGenerator';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { ContactFilters } from './contactFilters';
import type { ContactRowData } from './types';
import { useRefreshAfterExtraction } from './useRefreshAfterExtraction';

/** Everyone extracted from WhatsApp: searched and filtered on the server, page by page, with a selection. */
export function useContacts(filters: ContactFilters) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { scope } = filters;
  const query = useMemo<WaPageInput>(
    () => ({ search: search.trim() || null, ...scope }),
    [search, scope],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waContacts } = await gqlRequest(CrmAppWhatsappContactsDocument, {
        input: { ...query, page, page_size: pageSize },
      });
      return { rows: waContacts.items, total: waContacts.total };
    },
    [query],
  );
  const list = usePagedSearch<ContactRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WhatsAppUsers',
  });
  useRefreshAfterExtraction(list.refresh);
  const picked = useSelection(query, list.total);
  return { search, setSearch, list, picked };
}
