import { useCallback, useMemo } from 'react';

import type { ListSort } from '@/components/list-controls';
import { useSelection } from '@/features/wa/useSelection';
import { useWaTable } from '@/features/wa/useWaTable';
import type { WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppUserLeadsDocument } from '@/graphql/userLeads';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { withQuick } from './leadsView';
import type { LeadRowData } from './types';
import { useLeadsView } from './viewStore';

const NEWEST_FIRST: ListSort = { field: 'imported_at', dir: 'desc' };

/** The WhatsApp leads of the current view (search, filter, quick chips, list), page by page, with a selection. */
export function useUserLeads() {
  const { t } = useTranslation();
  const filter = useLeadsView((s) => s.filter);
  const quick = useLeadsView((s) => s.quick);
  const listId = useLeadsView((s) => s.listId);
  const { controls, set, order } = useWaTable(NEWEST_FIRST);
  const advanced = useMemo(() => withQuick(filter, quick), [filter, quick]);
  const query = useMemo<WaPageInput>(
    () => ({ ...set, advanced, list_id: listId || null }),
    [set, advanced, listId],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waUserLeads } = await gqlRequest(CrmAppUserLeadsDocument, {
        input: { ...query, ...order, page, page_size: pageSize },
      });
      return { rows: waUserLeads.items, total: waUserLeads.total };
    },
    [query, order],
  );
  const list = usePagedSearch<LeadRowData>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/UserLeads',
  });
  const picked = useSelection(query, list.total, order);
  return {
    controls,
    /** The set the view shows, for an export of it. */
    query,
    list,
    picked,
    filtered: advanced !== null || listId !== '',
    fetchPage,
  };
}

export type UserLeads = ReturnType<typeof useUserLeads>;
