import type { TableQueryState } from '@duncit/table';
import type { ClickstreamFilterInput } from '@duncit/gql-types';

/**
 * The paged Clickstream lists take `page` and `page_size` rather than a
 * table query, and their documents alias the list to `rows` so the shared
 * Apollo table bridge reads them. The table's search box narrows to one
 * screen (the only free-text filter the server has); its placeholder says so.
 */
export const pagedVariables = (q: TableQueryState) => ({ page: q.page, page_size: Math.min(q.pageSize, 100) });

export const withScreenSearch = (filter: ClickstreamFilterInput) => (q: TableQueryState) => ({
  ...pagedVariables(q),
  filter: q.search.trim() ? { ...filter, screen_name: q.search.trim() } : filter,
});
