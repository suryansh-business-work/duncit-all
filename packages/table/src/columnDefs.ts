import type {
  ColDef,
  ICellRendererParams,
  ITooltipParams,
  SuppressHeaderKeyboardEventParams,
  ValueGetterParams,
} from 'ag-grid-community';
import { columnHeader, isColumnSortable, sortingOrderOf } from './columnTypes';
import { EmailCell, isEmailField } from './cells/emailCell';
import { ColumnHeader, type ColumnHeaderParams } from './header/ColumnHeader';
import type { Translate } from './i18n';
import type { DuncitColumn, TableSortDir } from './types';

/** Class applied to plain-text cells so a global CSS rule can ellipsize them. */
export const TRUNCATE_CELL_CLASS = 'duncit-truncate-cell';

/** Effective hidden flag: persisted override wins, else the column's declared default. */
export function isColumnHidden<T>(
  column: DuncitColumn<T>,
  overrides: Record<string, boolean>,
): boolean {
  return overrides[column.field] ?? column.hide ?? false;
}

function buildValueGetter<T>(column: DuncitColumn<T>) {
  return (params: ValueGetterParams<T>): unknown => {
    if (!params.data) return undefined;
    if (column.valueGetter) return column.valueGetter(params.data);
    return (params.data as Record<string, unknown>)[column.field];
  };
}

/**
 * A column's own renderer wins. A plain column holding one email address gets
 * the console's action beside it (see EmailCell) — every grid in every console
 * at once, with no column definition naming it.
 */
function buildCellRenderer<T>(column: DuncitColumn<T>) {
  const render = column.cellRenderer;
  if (render) return (params: ICellRendererParams<T>) => (params.data ? render(params.data) : null);
  return isEmailField(column.field) ? EmailCell : undefined;
}

/**
 * Full-text hover tooltip for plain-text (non-renderer) cells so truncated content
 * is still readable. Custom renderers own their own layout, so they get no tooltip.
 */
function buildTooltipValueGetter<T>(column: DuncitColumn<T>) {
  if (column.cellRenderer) return undefined;
  return (params: ITooltipParams<T>): string | undefined => {
    const data = params.data;
    if (!data) return undefined;
    const raw = column.valueGetter
      ? column.valueGetter(data)
      : (data as Record<string, unknown>)[column.field];
    if (typeof raw === 'string') return raw;
    if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'bigint') {
      return String(raw);
    }
    return undefined;
  };
}

/**
 * Never-equal comparator for renderer columns.
 *
 * With `getRowId` set, AG Grid updates rows in place and then repaints only the
 * cells whose value changed by `===`. A plain-text cell IS its value, so that
 * gate is right for them — but a custom renderer draws from the WHOLE row, so a
 * cell can need a repaint while this column's own value is untouched (a status
 * chip that also reads `cancelled_by_staff`, an actions menu keyed on four
 * fields, a caption showing a sibling field). Those cells froze on the
 * pre-update row until something forced a full redraw, which is why callers
 * kept inventing composite valueGetters to fake a change.
 *
 * Declaring renderer cells never-equal makes every row update repaint them.
 * Untouched rows are skipped upstream — AG Grid only updates a row whose data
 * object identity changed — so with a normalizing client (Apollo returns stable
 * references for unchanged entities) this is reached only for rows that really
 * moved. A fetch that rebuilds every row object repaints every renderer cell on
 * the page instead: bounded by the page size, one React re-render each.
 *
 * `colDef.equals` has two consumers in AG Grid: this repaint gate, and the
 * row-span cache. A renderer column can therefore never form a row span — moot
 * while no table sets `enableCellSpan`/`spanRows`. Enabling
 * `enableCellChangeFlash` would likewise flash every renderer cell of an
 * updated row.
 */
const NEVER_EQUAL = () => false;

/**
 * Order-keeping comparator, on every column.
 *
 * The client-side row model re-sorts whatever it is handed the moment a column
 * def carries a `sort`, and it sorts by the column's VALUE — the value getter's
 * output. For a date column that is the formatted text ("8 Sep 2026"), so a
 * page the server had already put in chronological order came back out of the
 * grid in alphabetical-by-day order; every other column was one locale-compare
 * away from disagreeing with Mongo the same way.
 *
 * Ordering belongs to `fetchRows` — the server's sort, or `clientTableFetch`'s —
 * and the grid only ever holds one page of it. Answering "equal" for every pair
 * keeps the fetched order (Array#sort is stable), while the header arrows still
 * drive `onSortChanged` and the refetch that really re-orders the rows.
 */
const KEEP_FETCH_ORDER = () => 0;

/**
 * Keys pressed on the header's own sort and filter buttons belong to those
 * buttons. Without this, Enter on the filter button would also reach the header
 * cell's handler and sort the column; only a key on the cell itself is the grid's.
 */
function isInnerHeaderControlKey(params: SuppressHeaderKeyboardEventParams): boolean {
  const { target } = params.event;
  return target instanceof Element && !target.classList.contains('ag-header-cell');
}

/**
 * Derives AG Grid column defs from DuncitColumn[]. Sort display is controlled: the def
 * carries the hook's current sort so header arrows always mirror the query state.
 */
export function buildColDefs<T>(
  columns: ReadonlyArray<DuncitColumn<T>>,
  hiddenOverrides: Record<string, boolean>,
  sortBy: string | null,
  sortDir: TableSortDir,
  t: Translate,
): ColDef<T>[] {
  return columns.map((column) => ({
    colId: column.field,
    headerName: columnHeader(column, t),
    sortable: isColumnSortable(column),
    sortingOrder: sortingOrderOf(column),
    headerComponent: ColumnHeader,
    headerComponentParams: { duncitColumn: column } satisfies ColumnHeaderParams<T>,
    suppressHeaderKeyboardEvent: isInnerHeaderControlKey,
    hide: isColumnHidden(column, hiddenOverrides),
    pinned: column.pinned,
    width: column.width,
    flex: column.flex,
    minWidth: column.minWidth,
    sort: sortBy === column.field ? sortDir : null,
    comparator: KEEP_FETCH_ORDER,
    valueGetter: buildValueGetter(column),
    cellRenderer: buildCellRenderer(column),
    equals: column.cellRenderer ? NEVER_EQUAL : undefined,
    cellClass: column.cellRenderer ? undefined : TRUNCATE_CELL_CLASS,
    tooltipValueGetter: buildTooltipValueGetter(column),
  }));
}
