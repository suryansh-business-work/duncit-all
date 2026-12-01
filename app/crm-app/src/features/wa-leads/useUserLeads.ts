import { useCallback, useMemo, useState } from 'react';

import { useSelection } from '@/features/wa/useSelection';
import type { WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppUserLeadsDocument } from '@/graphql/userLeads';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { withQuick } from './leadsView';
import type { LeadRowData } from './types';
import { useLeadsView } from './viewStore';

/** The WhatsApp leads of the current view (search, filter, quick chips, list), page by page, with a selection. */
export function useUserLeads() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const filter = useLeadsView((s) => s.filter);
  const quick = useLeadsView((s) => s.quick);
  const listId = useLeadsView((s) => s.listId);
  const advanced = useMemo(() => withQuick(filter, quick), [filter, quick]);
  const query = useMemo<WaPageInput>(
    () => ({ search: search.trim() || null, advanced, list_id: listId || null }),
    [search, advanced, listId],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waUserLeads } = await gqlRequest(CrmAppUserLeadsDocument, {
        input: { ...query, page, page_size: pageSize },
      });
      return { rows: waUserLeads.items, total: waUserLeads.total };
    },
    [query],
  );
  const list = usePagedSearch<LeadRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/UserLeads',
  });
  const picked = useSelection(query, list.total);
  return { search, setSearch, list, picked, filtered: advanced !== null || listId !== '' };
}
