import { useCallback, useEffect, useRef, useState } from 'react';
import { columnHeader, isColumnFilterable } from '../columnTypes';
import { useTranslation, type Translate } from '../i18n';
import type { DuncitColumn, FilterableColumnType, TableFilterValue } from '../types';
import type { UseTablePrefsResult } from '../useTablePrefs';
import type { UseTableQueryResult } from '../useTableQuery';
import { useTableAiSearchApi, type TableAiSearchColumn } from './aiSearchContext';
import type { TableSearchSettings } from './searchSettings';

/** What the search box needs from the table: its settings, whether Enter is required, and the actions. */
export interface TableSearchControl {
  settings: TableSearchSettings;
  updateSettings: (patch: Partial<TableSearchSettings>) => void;
  /** This console can turn words into filters with AI. */
  aiAvailable: boolean;
  /** Typing does not search by itself: Enter or the search icon does (the person's choice, or AI). */
  submitOnly: boolean;
  /** An AI search is being understood. */
  busy: boolean;
  /** What the last AI search did, or why it fell back to plain text. */
  notice: { tone: 'info' | 'warning'; text: string } | null;
  submit: () => void;
  clear: () => void;
}

/**
 * Whether the table applies typing by itself, and after how long — read from the
 * saved search settings plus whether this console offers AI (an AI search is
 * never fired per keystroke, so it always waits for Enter or the icon).
 */
export function useSearchQueryOptions(settings: TableSearchSettings) {
  const api = useTableAiSearchApi();
  const aiOn = settings.ai && api !== null;
  return { searchDebounceMs: settings.debounceMs, searchOnSubmit: settings.submitOnly || aiOn };
}

/** The columns a person can filter by, as the model is told about them. */
export function aiSearchColumns<T>(columns: ReadonlyArray<DuncitColumn<T>>, t: Translate): TableAiSearchColumn[] {
  return columns.filter(isColumnFilterable).map((column) => ({
    field: column.field,
    label: columnHeader(column, t),
    type: column.type as FilterableColumnType,
    ...(column.type === 'enum' ? { options: column.options } : {}),
  }));
}

/**
 * The filters already on the table with the interpreted ones laid over them: a
 * column the AI filtered replaces that column's earlier filter, every other
 * column keeps its own.
 */
export function mergeAiFilters(
  current: ReadonlyArray<TableFilterValue>,
  interpreted: ReadonlyArray<TableFilterValue>,
): TableFilterValue[] {
  const replaced = new Set(interpreted.map((filter) => filter.field));
  return [...current.filter((filter) => !replaced.has(filter.field)), ...interpreted];
}

interface Args<T> {
  tableId: string;
  columns: ReadonlyArray<DuncitColumn<T>>;
  table: UseTableQueryResult<T>;
  prefs: UseTablePrefsResult;
}

/**
 * The search box's behaviour: a plain search on Enter or the icon, or — when the
 * person has AI search on and the console provides it — the typed words turned
 * into column filters. An AI search that fails or finds nothing falls back to
 * searching the words as plain text, and says so; it never leaves the table
 * unchanged without a word.
 */
export function useTableSearch<T>({ tableId, columns, table, prefs }: Readonly<Args<T>>): TableSearchControl {
  const api = useTableAiSearchApi();
  const { t } = useTranslation();
  const { search: settings, updateSearch } = prefs;
  const aiOn = settings.ai && api !== null;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<TableSearchControl['notice']>(null);
  const callRef = useRef(0);
  // The latest of both, read after the await: the table moves on while the model thinks.
  const tableRef = useRef(table);
  tableRef.current = table;

  // A reply that lands after the grid is gone, or after a newer search, is dropped.
  useEffect(
    () => () => {
      callRef.current = -1;
    },
    [],
  );

  const clear = useCallback(() => {
    callRef.current += 1;
    setBusy(false);
    setNotice(null);
    table.clearSearch();
  }, [table]);

  const submit = useCallback(() => {
    const text = table.searchInput.trim();
    if (!aiOn || api === null || text === '') {
      setNotice(null);
      table.submitSearch();
      return;
    }
    callRef.current += 1;
    const call = callRef.current;
    setBusy(true);
    setNotice(null);
    const fallBack = (message: string) => {
      setNotice({ tone: 'warning', text: message });
      tableRef.current.submitSearch();
    };
    api
      .interpret({ table: tableId, text, columns: aiSearchColumns(columns, t) })
      .then((result) => {
        if (call !== callRef.current) return;
        // Only columns this table can filter by: the server already cut the answer back, this keeps a
        // console whose provider is looser from putting a filter on a column the grid does not have.
        const allowed = new Set(columns.filter(isColumnFilterable).map((column) => column.field));
        const usable = result.filters.filter((filter) => allowed.has(filter.field));
        if (usable.length === 0 && result.search === '') {
          fallBack(t('shell.table.searchAiNoFilters', { vars: { text } }));
          return;
        }
        setNotice(result.summary ? { tone: 'info', text: result.summary } : null);
        tableRef.current.applySearchResult(result.search, mergeAiFilters(tableRef.current.query.filters, usable));
      })
      .catch(() => {
        if (call === callRef.current) fallBack(t('shell.table.searchAiFailed', { vars: { text } }));
      })
      .finally(() => {
        if (call === callRef.current) setBusy(false);
      });
  }, [aiOn, api, columns, t, table, tableId]);

  return {
    settings,
    updateSettings: updateSearch,
    aiAvailable: api !== null,
    submitOnly: settings.submitOnly || aiOn,
    busy,
    notice,
    submit,
    clear,
  };
}
