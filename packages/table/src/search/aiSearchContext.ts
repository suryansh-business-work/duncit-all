import { createContext, useContext } from 'react';
import type { DuncitColumnOption, FilterableColumnType, TableFilterOp, TableFilterValue } from '../types';

/** One filterable column of the grid, as the model is told about it. */
export interface TableAiSearchColumn {
  field: string;
  /** The header the reader sees, already translated. */
  label: string;
  type: FilterableColumnType;
  /** The allowed values of an `enum` column. */
  options?: ReadonlyArray<DuncitColumnOption>;
}

export interface TableAiSearchRequest {
  /** The grid's `tableId`; the server only uses it to say whose spend a call is. */
  table: string;
  /** What the person typed. */
  text: string;
  columns: ReadonlyArray<TableAiSearchColumn>;
}

export interface TableAiSearchResult {
  /** A leftover keyword to search anywhere in a row; empty when the words became filters. */
  search: string;
  filters: TableFilterValue[];
  /** One short sentence saying what the words were understood as. */
  summary: string;
}

const FILTER_OPS: ReadonlySet<string> = new Set<TableFilterOp>([
  'eq',
  'ne',
  'in',
  'contains',
  'gte',
  'lte',
  'between',
  'is_true',
  'is_false',
]);

const isFilterOp = (op: string): op is TableFilterOp => FILTER_OPS.has(op);

/**
 * One filter as the server's GraphQL answer carries it (missing parts are
 * `null`), as the table's own filter. `null` for an operator the table does not know.
 */
export function tableFilterFromServer(raw: {
  field: string;
  op: string;
  value?: string | null;
  values?: string[] | null;
}): TableFilterValue | null {
  if (!isFilterOp(raw.op)) return null;
  const filter: TableFilterValue = { field: raw.field, op: raw.op };
  if (raw.value !== null && raw.value !== undefined) filter.value = raw.value;
  if (raw.values) filter.values = raw.values;
  return filter;
}

/**
 * AI search, as a grid reads it.
 *
 * The grid only describes itself — its filterable columns and what was typed;
 * the console's shell runs the request, so this package needs no GraphQL
 * client. A grid rendered without the provider has no AI search option.
 */
export interface TableAiSearchApi {
  interpret: (request: TableAiSearchRequest) => Promise<TableAiSearchResult>;
}

const TableAiSearchContext = createContext<TableAiSearchApi | null>(null);

export const TableAiSearchProvider = TableAiSearchContext.Provider;

export function useTableAiSearchApi(): TableAiSearchApi | null {
  return useContext(TableAiSearchContext);
}
