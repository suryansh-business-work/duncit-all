import { useCallback } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { tableQueryToGql, type TableFetch, type TableQueryState } from '@duncit/table';

/** What the view adds to the table's own query: the group, community or list it is limited to. */
export type WaTableScope = Readonly<Record<string, string | null | undefined>>;

/** The WaPageInput of a table query, scope included. */
export const waTableInput = (q: TableQueryState, scope: WaTableScope = {}) => ({
  ...tableQueryToGql(q).query,
  ...Object.fromEntries(Object.entries(scope).filter(([, value]) => !!value)),
});

/**
 * `fetchRows` for the WhatsApp lists, which page as `{ items, total }` and take everything in one
 * `input: WaPageInput`. A new scope is a new data source, so the table starts again at page 1.
 */
export function useWaTableFetch<Row>(query: DocumentNode, root: string, scope: WaTableScope = {}): TableFetch<Row> {
  const client = useApolloClient();
  const scopeKey = JSON.stringify(scope);
  return useCallback(
    async (q: TableQueryState) => {
      const { data } = await client.query<Record<string, { items: Row[]; total: number }>>({
        query,
        variables: { input: waTableInput(q, JSON.parse(scopeKey) as WaTableScope) },
        fetchPolicy: 'network-only',
      });
      const page = data?.[root];
      return { rows: page?.items ?? [], total: page?.total ?? 0 };
    },
    [client, query, root, scopeKey],
  );
}
