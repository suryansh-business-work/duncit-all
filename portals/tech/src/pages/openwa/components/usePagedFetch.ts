import { useCallback } from 'react';
import type { TypedDocumentNode } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import type { TableFetch } from '@duncit/table';

interface PageVars<F> {
  filter?: F | null;
  page?: number | null;
  page_size?: number | null;
}

/**
 * The table's bridge to a list the server pages itself (events, audit log): the filter comes from the
 * form above the table, the page and its size from the table. The server has no free-text search, so the
 * table's search box narrows the page on screen only (its placeholder says so). `pick` and `searchOf`
 * must be stable: a new identity refetches.
 */
export function usePagedFetch<TData, TRow, F>(
  query: TypedDocumentNode<TData, PageVars<F>>,
  pick: (data: TData) => { items: TRow[]; total: number },
  filter: F,
  searchOf: (row: TRow) => string
): TableFetch<TRow> {
  const client = useApolloClient();
  return useCallback<TableFetch<TRow>>(
    async (q) => {
      const { data } = await client.query({ query, variables: { filter, page: q.page, page_size: q.pageSize }, fetchPolicy: 'network-only' });
      const page = data ? pick(data) : { items: [], total: 0 };
      const term = q.search.trim().toLowerCase();
      return { rows: term ? page.items.filter((row) => searchOf(row).toLowerCase().includes(term)) : page.items, total: page.total };
    },
    [client, query, pick, filter, searchOf]
  );
}
