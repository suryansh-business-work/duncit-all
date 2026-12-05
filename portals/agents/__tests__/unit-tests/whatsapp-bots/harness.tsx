import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { AisensyRow, NumberRow } from '../../../src/pages/whatsapp-bots/queries';

/**
 * What the WhatsApp bot tests share: a DuncitTable stand-in that fetches its rows and renders every
 * column (cellRenderer, else valueGetter, else the field), the tables it saw, and the numbers fixtures.
 */

type Column = { field: string; headerName: string; options?: { value: string; label: string }[]; valueGetter?: (row: never) => unknown; cellRenderer?: (row: never) => ReactNode };
interface TableProps {
  tableId: string;
  ariaLabel: string;
  emptyText: string;
  columns: Column[];
  getRowId: (row: never) => string;
  fetchRows: (query: object) => Promise<{ rows: unknown[] }>;
  onRowClick?: (row: never) => void;
  toolbarActions?: ReactNode;
  defaultSort?: { field: string; dir: string };
}

/** A fixture as the API sends it: with its __typename, which the picked row types leave out. */
export type Typed<T> = T & { __typename: string };

export interface SeenTable {
  props: TableProps;
  /** The rows the table's fetch answers for a search. */
  rows: (search?: string) => Promise<unknown[]>;
}

export const tables = new Map<string, SeenTable>();
/** Rows the stand-in useApolloTableFetch answers, by result key. */
const serverRows = new Map<string, unknown[]>();
export const setServerRows = (key: string, rows: unknown[]) => serverRows.set(key, rows);
export const clearServerRows = () => serverRows.clear();
/** Every useApolloTableFetch call's arguments, by result key. */
export const fetchCalls = new Map<string, unknown[]>();

const QUERY = { page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] };

function cellOf(column: Column, row: Record<string, unknown>): ReactNode {
  if (column.cellRenderer) return column.cellRenderer(row as never);
  if (column.valueGetter) return String(column.valueGetter(row as never));
  return String(row[column.field] ?? '');
}

export function TableStandIn(props: Readonly<TableProps>) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  tables.set(props.tableId, { props, rows: async (search = '') => (await props.fetchRows({ ...QUERY, search })).rows });
  useEffect(() => {
    let live = true;
    const load = async () => {
      const result = await props.fetchRows({ ...QUERY, search: '' });
      if (live) setRows(result.rows as Record<string, unknown>[]);
    };
    load().catch((error: unknown) => console.error(error));
    return () => {
      live = false;
    };
  }, [props.fetchRows]);
  return (
    <section data-testid={`table-${props.tableId}`} aria-label={props.ariaLabel}>
      <div>{props.toolbarActions}</div>
      {rows.length === 0 ? <p>{props.emptyText}</p> : null}
      {rows.map((row) => {
        const id = props.getRowId(row as never);
        return (
          <div key={id} data-testid={`row-${id}`}>
            {props.onRowClick ? (
              <button type="button" onClick={() => props.onRowClick?.(row as never)}>
                {`open-row-${id}`}
              </button>
            ) : null}
            {props.columns.map((column) => (
              <div key={column.field} data-field={column.field}>
                {cellOf(column, row)}
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}

export function apolloTableFetchStandIn(...args: unknown[]) {
  const key = String(args[2]);
  fetchCalls.set(key, args);
  return () => {
    const rows = serverRows.get(key) ?? [];
    return Promise.resolve({ rows, total: rows.length });
  };
}

/** A column's value for a row, as the table would show it in text. */
export const valueOf = (tableId: string, field: string, row: unknown): unknown => {
  const column = tables.get(tableId)?.props.columns.find((c) => c.field === field);
  return column?.valueGetter ? column.valueGetter(row as never) : (row as Record<string, unknown>)[field];
};

/** The rows a seen table's fetch answers for a search. */
export const rowsOf = (tableId: string, search = ''): Promise<unknown[]> => {
  const table = tables.get(tableId);
  if (!table) throw new Error(`No table ${tableId} was rendered`);
  return table.rows(search);
};

export const columnOf = (tableId: string, field: string): Column | undefined => tables.get(tableId)?.props.columns.find((c) => c.field === field);

export const renderWith = (ui: ReactElement, mocks: readonly MockedResponse[] = [], path = '/', route = '/') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={ui} />
          <Route path="*" element={<p>somewhere else</p>} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

export const botOnNumber = (id: string, name: string, status: 'DRAFT' | 'ACTIVE' | 'PAUSED' = 'ACTIVE', testMode = false): Typed<NumberRow['bots'][number]> => ({
  __typename: 'WhatsappBotOnNumber',
  id,
  name,
  status,
  test_mode: testMode,
});

export const numberRow = (over: Partial<NumberRow> = {}): Typed<NumberRow> => ({
  __typename: 'WhatsappBotNumber',
  key: 'n1',
  label: 'Support line',
  phone: '919800000001',
  status: 'CONNECTED',
  ready: true,
  engine: 'baileys',
  webhook_url: 'https://staging.server.duncit.com/webhooks/aisensy/n1',
  bots: [botOnNumber('f1', 'Welcome bot')],
  ...over,
});

export const overview = (provider: 'AISENSY' | 'OPENWA', numbers: NumberRow[], over: Record<string, unknown> = {}) => ({
  whatsappBotNumbers: { __typename: 'WhatsappBotNumbers', provider, events_enabled: true, webhook_secret_set: true, numbers, ...over },
});

export const aisensyRow = (over: Partial<AisensyRow> = {}): Typed<AisensyRow> => ({
  __typename: 'AisensyNumber',
  key: 'n1',
  label: 'Support line',
  phone: '919800000001',
  project_id: '0123456789abcdef01234567',
  has_api_key: true,
  has_project_key: false,
  is_default: false,
  ...over,
});

export const flowRow = (id: string, name: string, status: 'DRAFT' | 'ACTIVE' | 'PAUSED' = 'ACTIVE') => ({
  __typename: 'AutomationFlow',
  id,
  name,
  description: '',
  status,
  trigger: 'MESSAGE',
  run_count: 0,
  last_run_at: null,
  updated_at: '2026-12-01T10:00:00.000Z',
});
