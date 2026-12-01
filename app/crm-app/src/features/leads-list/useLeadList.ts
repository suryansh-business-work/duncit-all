import { useCallback, useMemo, useState } from 'react';

import type { CrmLeadNearInput } from '@/generated/graphql/graphql';
import type { LeadKind } from '@/features/leads/leadKinds';
import { PAGE_SIZE, usePagedSearch } from '@/hooks/usePagedSearch';
import type { LeadListFilters } from './filterFields';
import { LEAD_LIST_KINDS, type LeadListRow } from './listKinds';
import { toTableQuery, type LeadListSort } from './listQuery';

export interface LeadListParams {
  kind: LeadKind;
  search: string;
  filters: LeadListFilters;
  sort: LeadListSort;
  /** A Nearby leads search's centre and radius, or null for every lead. */
  near: CrmLeadNearInput | null;
}

/** The first page's summary, which a nearby search reports as its result. */
export interface LeadListSummary {
  /** Bumped on every first page, so a waiting nearby search sees the answer to its own read. */
  seq: number;
  total: number;
  unplaced: number | null;
  /** Whether the first page was read with a nearby search on. */
  nearby: boolean;
  /** The first page could not be read (the list shows why). */
  failed: boolean;
}

const NO_SUMMARY: LeadListSummary = {
  seq: 0,
  total: 0,
  unplaced: null,
  nearby: false,
  failed: false,
};

/**
 * One kind's lead listing — the portal's `*LeadsTable` read with its search,
 * filters, sort and Nearby `near` — page by page. Any change starts again
 * from page 1.
 */
export function useLeadList(params: LeadListParams, fallbackError: string) {
  const { kind, search, filters, sort, near } = params;
  const [summary, setSummary] = useState<LeadListSummary>(NO_SUMMARY);
  /** The view on screen: what page 1 asks the server for. */
  const view = useMemo(() => {
    const definition = LEAD_LIST_KINDS[kind];
    const input = { search, filters, sort, kind: definition, nearby: Boolean(near) };
    return { query: toTableQuery(input, 1, PAGE_SIZE), near };
  }, [kind, search, filters, sort, near]);
  const readPage = useCallback(
    (page: number, pageSize: number) =>
      LEAD_LIST_KINDS[kind].fetchPage({
        query: { ...view.query, page, page_size: pageSize },
        near: view.near,
      }),
    [kind, view],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const nearby = Boolean(view.near);
      const report = (next: Omit<LeadListSummary, 'seq' | 'nearby'>) => {
        if (page === 1) setSummary((prev) => ({ ...next, seq: prev.seq + 1, nearby }));
      };
      try {
        const result = await readPage(page, pageSize);
        report({ total: result.total, unplaced: result.unplaced ?? null, failed: false });
        return { rows: result.rows, total: result.total };
      } catch (error) {
        report({ total: 0, unplaced: null, failed: true });
        throw error;
      }
    },
    [readPage, view],
  );
  const list = usePagedSearch<LeadListRow>(fetchPage, {
    fallbackError,
    scope: 'crm-app/useLeadList',
  });
  return { ...list, summary, view, readPage };
}
