import { useCallback, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import type { TableQueryState } from '@duncit/table';
import { downloadBase64File } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { useAiTagging } from '../../../components/wa-shared/WaAiTagging/useAiTagging';
import { useLeadFacets, useLeadLists } from '../useLeadFacets';
import { WA_EXPORT_LEADS, WA_LEADS_PAGE, type LeadRow } from '../waLeads.gql';
import { leadsPageInput } from './leadsView';
import { useLeadSelection } from './useLeadSelection';
import { useLeadsView } from './useLeadsView';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** What the Leads tab reads and does: the rows of the current view, who is picked, and the actions on them. */
export function useLeadsTab(onChanged: () => void) {
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const view = useLeadsView();
  const picked = useLeadSelection(view.scope);
  const { facets, suggestions, refetch: refetchFacets } = useLeadFacets();
  const { lists, manualOptions } = useLeadLists();
  const { run, error, saving: exporting, clearError } = useWaAction('WaLeads');

  /** Reads everything again after a change: the rows, the pickers and the counters. */
  const reload = useCallback(() => {
    refetchRef.current?.();
    fireAndForget(refetchFacets(), logs.portal.crm, 'WaLeads', 'facets');
    onChanged();
  }, [refetchFacets, onChanged]);

  const tagging = useAiTagging(reload);

  const { scope } = view;
  const fetchRows = useCallback(
    async (q: TableQueryState) => {
      const { data } = await client.query<{ waUserLeads: { items: LeadRow[]; total: number } | null }>({
        query: WA_LEADS_PAGE,
        variables: { input: leadsPageInput(q, scope) },
        fetchPolicy: 'network-only',
      });
      const page = data?.waUserLeads;
      return { rows: page?.items ?? [], total: page?.total ?? 0 };
    },
    [client, scope],
  );

  const exportView = () =>
    run('export', async () => {
      const { data } = await client.query<{ waExportUserLeads: string | null }>({
        query: WA_EXPORT_LEADS,
        variables: { query: picked.query },
        fetchPolicy: 'network-only',
      });
      if (data?.waExportUserLeads) downloadBase64File(data.waExportUserLeads, 'whatsapp-leads.xlsx', XLSX_MIME);
    });

  return {
    view,
    picked,
    facets,
    suggestions,
    manualOptions,
    listName: lists.find((list) => list.id === view.listId)?.name ?? '',
    tagging,
    fetchRows,
    refetchRef,
    reload,
    exportView,
    exporting,
    error,
    clearError,
  };
}
