import { useMemo } from 'react';
import {
  DuncitTable,
  TableAiSearchProvider,
  clientTableFetch,
  type DuncitColumn,
  type TableAiSearchApi,
  type TableAiSearchResult,
} from '@duncit/table';

export interface PodRowMock {
  id: string;
  pod: string;
  city: string;
  seats: number;
}

export interface SearchSettingsMock {
  rows: PodRowMock[];
  /**
   * What the server's model would answer for a sentence. The real call is one
   * generic query in the console's shell; the demo answers from this list so
   * it runs with no server.
   */
  understood: Array<{ text: string; result: TableAiSearchResult }>;
}

const POD_COLUMNS: DuncitColumn<PodRowMock>[] = [
  { field: 'id', headerName: 'Pod', type: 'text', minWidth: 150 },
  { field: 'pod', headerName: 'Title', type: 'text', flex: 1, minWidth: 180 },
  { field: 'city', headerName: 'City', type: 'text', width: 140 },
  { field: 'seats', headerName: 'Seats', type: 'number', width: 110 },
];

const podRowId = (row: PodRowMock) => row.id;

/**
 * A grid with the search settings next to its search box (open the sliders
 * button: wait time after typing, search only on Enter or the icon, AI search),
 * inside a console that provides AI search. With AI search on, a sentence is
 * turned into the grid's own filters, which show as chips and can be removed.
 */
export function SearchSettingsDemo({ rows, understood }: Readonly<SearchSettingsMock>) {
  const fetchRows = useMemo(
    () => clientTableFetch(rows, (row) => `${row.pod} ${row.city} ${row.id}`, POD_COLUMNS),
    [rows],
  );
  const api = useMemo<TableAiSearchApi>(
    () => ({
      interpret: async ({ text }) =>
        understood.find((entry) => entry.text === text.trim().toLowerCase())?.result ?? { search: text, filters: [], summary: '' },
    }),
    [understood],
  );

  return (
    <TableAiSearchProvider value={api}>
      <DuncitTable<PodRowMock>
        tableId="docs-demo-search-settings"
        ariaLabel="Pods"
        columns={POD_COLUMNS}
        fetchRows={fetchRows}
        getRowId={podRowId}
      />
    </TableAiSearchProvider>
  );
}

/** Pods in two cities; "pods in pune with more than 10 seats" becomes two filters. */
export const SEARCH_SETTINGS_MOCK: SearchSettingsMock = {
  rows: [
    { id: 'DUN-POD-4821', pod: 'Sunday Badminton Doubles', city: 'Bengaluru', seats: 8 },
    { id: 'DUN-POD-4822', pod: 'Evening Football 5s', city: 'Pune', seats: 14 },
    { id: 'DUN-POD-4823', pod: 'Sunrise Yoga', city: 'Pune', seats: 12 },
    { id: 'DUN-POD-4824', pod: 'Table Tennis Ladder', city: 'Pune', seats: 6 },
    { id: 'DUN-POD-4825', pod: 'Terrace Chess Club', city: 'Mumbai', seats: 10 },
  ],
  understood: [
    {
      text: 'pods in pune with more than 10 seats',
      result: {
        search: '',
        filters: [
          { field: 'city', op: 'eq', value: 'Pune' },
          { field: 'seats', op: 'gte', value: '11' },
        ],
        summary: 'City is Pune and Seats is at least 11.',
      },
    },
  ],
};
