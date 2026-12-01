import { useEffect } from 'react';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { formatDate } from '@duncit/datetime';

import { renderWithTheme } from '@/test-utils';
import { ListControls, LocalTable, useListControls, type ListField } from '..';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A portal table's search, sort and filters above a phone list, for every kind of column. */

const FIELDS: ListField[] = [
  { field: 'name', label: 'Name', type: 'text' },
  { field: 'score', label: 'Score', type: 'number' },
  { field: 'is_active', label: 'Status', type: 'boolean' },
  { field: 'created_at', label: 'Created', type: 'date' },
  {
    field: 'kind',
    label: 'Kind',
    type: 'enum',
    options: [
      { value: 'A', label: 'Alpha' },
      { value: 'B', label: 'Beta' },
    ],
  },
  { field: 'facts', label: 'Facts', type: 'text', sortable: false, filterable: false },
];

let latest: ReturnType<typeof useListControls>;
function Harness() {
  const controls = useListControls();
  useEffect(() => {
    latest = controls;
  });
  return (
    <ListControls fields={FIELDS} controls={controls} searchPlaceholder="Find" testID="list" />
  );
}
const query = () => latest.toQuery(1, 25);
const openFilters = () => fireEvent.press(screen.getByTestId('list-filters'));
const apply = () => act(async () => fireEvent.press(screen.getByTestId('list-filter-apply')));

/** Answer the phone's date picker with a day. */
const pickDay = async (testID: string, day: Date) => {
  (DateTimePickerAndroid.open as jest.Mock).mockImplementation(({ onChange }) =>
    onChange({ type: 'set' }, day),
  );
  await act(async () => fireEvent.press(screen.getByTestId(testID)));
};

beforeEach(() => jest.clearAllMocks());

describe('ListControls', () => {
  it('asks for the server’s own order until one is picked, and only for fields it sorts', () => {
    renderWithTheme(<Harness />);
    expect(query()).toEqual({
      search: null,
      page: 1,
      page_size: 25,
      sort_by: null,
      sort_dir: null,
      filters: [],
    });
    fireEvent.press(screen.getByTestId('list-sort'));
    expect(screen.queryByTestId('list-sort-sheet-facts')).toBeNull();
    expect(screen.queryByTestId('list-sort-sheet-asc')).toBeNull();
    fireEvent.press(screen.getByTestId('list-sort-sheet-created_at'));
    expect(query()).toMatchObject({ sort_by: 'created_at', sort_dir: 'desc' });
    fireEvent.press(screen.getByTestId('list-sort-sheet-asc'));
    // Tapping the sorted one again keeps the direction that was chosen.
    fireEvent.press(screen.getByTestId('list-sort-sheet-created_at'));
    expect(query()).toMatchObject({ sort_by: 'created_at', sort_dir: 'asc' });
    fireEvent.press(screen.getByTestId('list-sort-sheet-default'));
    expect(query()).toMatchObject({ sort_by: null });
  });

  it('filters whole days, either end open, and says so on the chip', async () => {
    renderWithTheme(<Harness />);
    openFilters();
    expect(screen.queryByTestId('list-filter-facts-value')).toBeNull();
    const from = new Date(2026, 8, 1, 15, 30);
    await pickDay('list-filter-created_at-from', from);
    await pickDay('list-filter-created_at-to', new Date(2026, 8, 8, 9, 0));
    await apply();
    expect(query().filters).toEqual([
      {
        field: 'created_at',
        op: 'between',
        values: [
          new Date(2026, 8, 1, 0, 0, 0, 0).toISOString(),
          new Date(2026, 8, 8, 23, 59, 59, 999).toISOString(),
        ],
      },
    ]);
    expect(screen.getByTestId('list-active-created_at')).toHaveTextContent(
      new RegExp(formatDate(from)),
    );
    // Reopened on what is applied; one end cleared leaves the other.
    openFilters();
    fireEvent.press(screen.getByTestId('list-filter-created_at-to-clear'));
    await apply();
    expect(query().filters).toEqual([
      { field: 'created_at', op: 'gte', value: new Date(2026, 8, 1, 0, 0, 0, 0).toISOString() },
    ]);
  });

  it('refuses a number that is not one, and a range the wrong way round, keeping the sheet open', async () => {
    renderWithTheme(<Harness />);
    openFilters();
    fireEvent.changeText(screen.getByTestId('list-filter-score-value'), '4x');
    await apply();
    expect(screen.getByText('Enter a number.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('list-filter-score-op-between'));
    fireEvent.changeText(screen.getByTestId('list-filter-score-value'), '40');
    fireEvent.changeText(screen.getByTestId('list-filter-score-value-to'), 'ten');
    await apply();
    expect(screen.getByTestId('list-filter-score-value-to-error')).toHaveTextContent(
      'Enter a number.',
    );
    fireEvent.changeText(screen.getByTestId('list-filter-score-value-to'), '10');
    await pickDay('list-filter-created_at-from', new Date(2026, 8, 9));
    await pickDay('list-filter-created_at-to', new Date(2026, 8, 1));
    await apply();
    // Both the range of numbers and the range of days.
    expect(screen.getAllByText('The first value cannot be after the second')).toHaveLength(2);
    expect(query().filters).toEqual([]);
    fireEvent.changeText(screen.getByTestId('list-filter-score-value-to'), '50.5');
    fireEvent.press(screen.getByTestId('list-filter-created_at-from-clear'));
    await apply();
    expect(query().filters).toEqual([
      { field: 'score', op: 'between', values: ['40', '50.5'] },
      expect.objectContaining({ field: 'created_at', op: 'lte' }),
    ]);
  });

  it('filters yes / no / any, several options and text that is not something', async () => {
    renderWithTheme(<Harness />);
    openFilters();
    fireEvent.press(screen.getByTestId('list-filter-is_active-false'));
    fireEvent.press(screen.getByTestId('list-filter-kind-A'));
    fireEvent.press(screen.getByTestId('list-filter-kind-B'));
    fireEvent.press(screen.getByTestId('list-filter-kind-A'));
    fireEvent.press(screen.getByTestId('list-filter-name-op-ne'));
    fireEvent.changeText(screen.getByTestId('list-filter-name-value'), ' test ');
    await apply();
    expect(query().filters).toEqual([
      { field: 'name', op: 'ne', value: 'test' },
      { field: 'is_active', op: 'is_false' },
      { field: 'kind', op: 'in', values: ['B'] },
    ]);
    expect(
      screen.getByTestId('list-filter-count', { includeHiddenElements: true }),
    ).toHaveTextContent('3');
    expect(screen.getByTestId('list-filters')).toHaveProp('aria-label', 'Filters (3)');
    expect(screen.getByTestId('list-active-name')).toHaveTextContent(/Name ≠ test/);
    expect(screen.getByTestId('list-active-is_active')).toHaveTextContent(/Status: No/);
    expect(screen.getByTestId('list-active-kind')).toHaveTextContent(/Kind: Beta/);
    openFilters();
    fireEvent.press(screen.getByTestId('list-filter-is_active-none'));
    await apply();
    expect(query().filters).toHaveLength(2);
    openFilters();
    fireEvent.press(screen.getByTestId('list-filter-clear-all'));
    expect(query().filters).toEqual([]);
    expect(screen.queryByTestId('list-active')).toBeNull();
  });

  it('adds the filters a screen pins in front of the person’s own', async () => {
    renderWithTheme(<Harness />);
    openFilters();
    fireEvent.changeText(screen.getByTestId('list-filter-name-value'), 'a');
    await apply();
    expect(latest.toQuery(2, 10, [{ field: 'job_id', op: 'eq', value: 'j1' }])).toMatchObject({
      page: 2,
      page_size: 10,
      filters: [
        { field: 'job_id', op: 'eq', value: 'j1' },
        { field: 'name', op: 'contains', value: 'a' },
      ],
    });
  });
});

describe('LocalTable', () => {
  const rows = [
    { name: 'One', score: 1, is_active: true, created_at: '2026-09-02T10:00:00.000Z', kind: 'A' },
    {
      name: 'Two',
      score: null,
      is_active: false,
      created_at: '2026-09-04T10:00:00.000Z',
      kind: 'B',
    },
  ];
  it('says when there is nothing, or nothing matches, and offers no server tools', () => {
    renderWithTheme(
      <LocalTable
        id="local"
        label="Rows"
        rows={rows}
        fields={FIELDS}
        searchOf={(row) => row.name}
        empty="Nothing here"
        renderRow={() => null}
        testID="local"
      />,
    );
    expect(screen.queryByText('Nothing here')).toBeNull();
    expect(screen.queryByTestId('local-more')).toBeNull();
    fireEvent.changeText(screen.getByTestId('local-search'), 'zzz');
    expect(screen.getByText('Nothing here')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('local-tools-open'));
    expect(screen.queryByTestId('local-tools-changes')).toBeNull();
  });
});
