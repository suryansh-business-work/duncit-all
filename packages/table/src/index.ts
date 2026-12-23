export { DuncitTable } from './DuncitTable';
export { useTableQuery } from './useTableQuery';
export { useTablePrefs } from './useTablePrefs';
// Ticks, a row range or "all matching" for a table's own bulk actions.
export { useRowSelection, type PickedRows } from './useRowSelection';
export type { DuncitTableSelection } from './useGridSelection';
export { buildAgTheme } from './theme';
export { tableQueryToGql } from './gql';
export { filterChipLabel } from './toolbar/filterState';
export { fallbackT, useTranslation } from './i18n';
export type { Translate } from './i18n';
export { makeApolloTableFetch, useApolloTableFetch } from './apolloFetch';
export type { ApolloTableFetchOptions, TableGqlClient } from './apolloFetch';
export { clientTableFetch } from './clientFetch';
// The server-side bulk delete a console's shell provides to every grid.
export { TableBulkDeleteProvider, useTableBulkDeleteApi } from './bulk/bulkDeleteContext';
export type { BulkDeleteMode, BulkDeleteRequest, TableBulkDeleteApi } from './bulk/bulkDeleteContext';
// The change log a console's shell provides to every grid.
export { TableChangeLogProvider, useTableChangeLogApi } from './changeLog/changeLogContext';
export type { TableChangeAction, TableChangeLogApi, TableChangeLogRow } from './changeLog/changeLogContext';
// The AI search a console's shell provides to every grid's search box.
export { TableAiSearchProvider, tableFilterFromServer, useTableAiSearchApi } from './search/aiSearchContext';
export type {
  TableAiSearchApi,
  TableAiSearchColumn,
  TableAiSearchRequest,
  TableAiSearchResult,
} from './search/aiSearchContext';
export {
  SEARCH_DEBOUNCE_DEFAULT_MS,
  SEARCH_DEBOUNCE_MAX_MS,
  SEARCH_DEBOUNCE_MIN_MS,
} from './search/searchSettings';
export type { TableSearchSettings } from './search/searchSettings';
// What a console offers beside every email address its grids show (the shell's Validate button).
export { TableEmailActionProvider, isEmailField } from './cells/emailCell';
export type { TableEmailAction } from './cells/emailCell';
export {
  actionsColumn,
  activeChipColumn,
  dateColumn,
  entityIdColumn,
  formatDateCell,
  LabeledIds,
  labeledIdsText,
  rowMenuColumn,
  EM_DASH,
} from './cells';
export type {
  ActionsColumnOptions,
  ActiveChipColumnOptions,
  DateColumnOptions,
  EntityIdColumnOptions,
  LabeledId,
  PresentLabeledId,
  RowActionOptions,
  RowMenuColumnOptions,
  RowMenuItem,
} from './cells';
export { isColumnFilterable, isColumnSortable } from './columnTypes';
export type {
  DuncitColumn,
  DuncitColumnOption,
  DuncitColumnType,
  TableFetch,
  TableFilterOp,
  TableFilterValue,
  TablePage,
  TableQuerySnapshot,
  TableQueryState,
  TableSortDir,
} from './types';
