import { tableQueryToGql, type TableQueryState } from '@duncit/table';
import type { WaLeadFilter } from '@duncit/utils';

/**
 * What the leads table shows beside its own search and column filters — the advanced filter, the
 * quick chips (`@duncit/utils` crm-wa-view) and the open list — as one server query.
 */
export {
  isWaQuickKey as isQuickKey,
  toggleWaQuick as toggleQuick,
  WA_QUICK_FILTERS as QUICK_FILTERS,
  waQuickAllowed as quickAllowed,
  withWaQuick as withQuick,
} from '@duncit/utils';
export type { WaQuickKey as QuickKey } from '@duncit/utils';

export interface LeadsScope {
  advanced: WaLeadFilter | null;
  listId: string;
}

/** The set of leads a view covers, whatever page it is on. */
export function leadsSetQuery(query: TableQueryState, scope: LeadsScope) {
  return {
    search: query.search || null,
    filters: tableQueryToGql(query).query.filters,
    advanced: scope.advanced,
    list_id: scope.listId || null,
  };
}

/** One page of that set. */
export const leadsPageInput = (query: TableQueryState, scope: LeadsScope) => ({
  ...leadsSetQuery(query, scope),
  page: query.page,
  page_size: query.pageSize,
  sort_by: query.sortBy,
  sort_dir: query.sortDir,
});
