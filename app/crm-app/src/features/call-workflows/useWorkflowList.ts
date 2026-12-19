import { useEffect, useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import {
  CrmAppCallWorkflowsDocument,
  CrmAppSetCallWorkflowActiveDocument,
} from '@/graphql/callWorkflows';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { SEARCH_DEBOUNCE_MS } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

export type WorkflowRow = ResultOf<typeof CrmAppCallWorkflowsDocument>['crmCallWorkflows'][number];

/**
 * The Dynamic Content workflows, active first (the server's order), searched
 * on the server by name, description or entry conditions, each switched on or
 * off from its row.
 */
export function useWorkflowList() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const variables = useMemo(() => ({ filter: { search: query || null } }), [query]);
  const list = useGqlQuery(CrmAppCallWorkflowsDocument, variables, {
    fallbackError: t('crmApp.common.loadFailed'),
  });

  const setActive = async (row: WorkflowRow, isActive: boolean) => {
    setSwitching(row.id);
    setError(null);
    try {
      await gqlRequest(CrmAppSetCallWorkflowActiveDocument, { id: row.id, is_active: isActive });
      await list.refetch();
    } catch (error_) {
      setError(errorMessage(error_, t('crmApp.common.saveFailed')));
    } finally {
      setSwitching(null);
    }
  };

  return {
    rows: list.data?.crmCallWorkflows ?? [],
    loading: list.loading,
    loadError: list.error,
    reload: list.refetch,
    search,
    setSearch,
    switching,
    error,
    setActive,
  };
}
