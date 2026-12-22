import { useMemo, type ReactNode } from 'react';
import { gql } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import {
  TableAiSearchProvider as GridAiSearchProvider,
  tableFilterFromServer,
  type TableAiSearchApi,
  type TableAiSearchResult,
  type TableFilterValue,
} from '@duncit/table';
import { useTranslation } from '../i18n/useTranslation';

export const TABLE_AI_SEARCH = gql`
  query TableAiSearch($input: TableAiSearchInput!) {
    tableAiSearch(input: $input) {
      search
      summary
      filters {
        field
        op
        value
        values
      }
    }
  }
`;

interface TableAiSearchData {
  tableAiSearch: {
    search: string;
    summary: string;
    filters: Array<{ field: string; op: string; value?: string | null; values?: string[] | null }>;
  };
}

export interface TableAiSearchProviderProps {
  /** No signed-in person, no AI search — a grid then offers no AI option. */
  enabled: boolean;
  children: ReactNode;
}

/**
 * Gives every grid in the console the AI option of its search box. The grid
 * names its filterable columns and what was typed; the server turns the words
 * into those columns' filters as the signed-in person, counted against their AI
 * usage limits. It reads no rows: the filters run through the grid's own query.
 */
export function TableAiSearchProvider({ enabled, children }: Readonly<TableAiSearchProviderProps>) {
  const client = useApolloClient();
  const { t } = useTranslation();
  const api = useMemo<TableAiSearchApi | null>(() => {
    if (!enabled) return null;
    return {
      interpret: async ({ table, text, columns }): Promise<TableAiSearchResult> => {
        const { data } = await client.query<TableAiSearchData>({
          query: TABLE_AI_SEARCH,
          variables: {
            input: {
              table,
              text,
              columns: columns.map(({ field, label, type, options }) => ({
                field,
                label,
                type,
                options: options?.map(({ value, label: optionLabel }) => ({ value, label: optionLabel })),
              })),
            },
          },
          fetchPolicy: 'network-only',
        });
        if (!data) throw new Error(t('shell.table.searchAiNoData'));
        const { search, summary, filters } = data.tableAiSearch;
        return {
          search,
          summary,
          filters: filters.map(tableFilterFromServer).filter((filter): filter is TableFilterValue => filter !== null),
        };
      },
    };
  }, [client, enabled, t]);
  return <GridAiSearchProvider value={api}>{children}</GridAiSearchProvider>;
}
