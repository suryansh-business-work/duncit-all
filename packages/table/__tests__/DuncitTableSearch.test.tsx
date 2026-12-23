import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DuncitTable } from '../src/DuncitTable';
import { TableAiSearchProvider, type TableAiSearchApi, type TableAiSearchResult } from '../src/search/aiSearchContext';
import { loadSearchSettings } from '../src/persistence';
import type { DuncitColumn, TablePage, TableQueryState } from '../src/types';

type Person = { id: string; name: string; status: string };

const people: Person[] = Array.from({ length: 12 }, (_, i) => ({ id: `p${i + 1}`, name: `Person ${i + 1}`, status: i % 2 ? 'PAID' : 'PENDING' }));

const columns: DuncitColumn<Person>[] = [
  { field: 'name', headerName: 'Name', type: 'text' },
  {
    field: 'status',
    headerName: 'Status',
    type: 'enum',
    options: [
      { value: 'PENDING', label: 'Pending' },
      { value: 'PAID', label: 'Paid' },
    ],
  },
];

const makeFetch = () =>
  vi.fn(async (q: TableQueryState): Promise<TablePage<Person>> => {
    let data = people;
    if (q.search) data = data.filter((p) => p.name.toLowerCase().includes(q.search.toLowerCase()));
    return { rows: data.slice(0, q.pageSize), total: data.length };
  });

const result = (over: Partial<TableAiSearchResult> = {}): TableAiSearchResult => ({
  search: '',
  filters: [{ field: 'status', op: 'in', values: ['PENDING'] }],
  summary: 'Pending people',
  ...over,
});

let tableSeq = 0;
function setup(ai: TableAiSearchApi | null = null, tableId = `search-${(tableSeq += 1)}`) {
  const fetchRows = makeFetch();
  const view = render(
    <TableAiSearchProvider value={ai}>
      <DuncitTable<Person> tableId={tableId} columns={columns} fetchRows={fetchRows} getRowId={(row) => row.id} />
    </TableAiSearchProvider>,
  );
  return { fetchRows, tableId, ...view };
}

const searchBox = () => screen.getByRole('textbox', { name: 'Search…' });
const type = (value: string) => fireEvent.change(searchBox(), { target: { value } });
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const openSettings = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Search settings' }));
  return screen.findByTestId('table-search-settings');
};
const lastCall = (fetchRows: ReturnType<typeof makeFetch>) => fetchRows.mock.calls.at(-1)?.[0];

beforeEach(() => {
  window.localStorage.clear();
});

describe('search settings', () => {
  it('opens beside the search box with the delay and the Enter switch, and no AI without a console that provides it', async () => {
    setup();
    const panel = await openSettings();
    expect(within(panel).getByRole('spinbutton', { name: 'Wait after typing (milliseconds)' })).toHaveValue(800);
    expect(within(panel).getByRole('switch', { name: 'Search only on Enter or the search icon' })).not.toBeChecked();
    expect(within(panel).queryByRole('switch', { name: 'AI search' })).toBeNull();
  });

  it('waits the delay that was set, and keeps it for this table', async () => {
    const { fetchRows, tableId } = setup();
    await screen.findByText('Person 1');
    const panel = await openSettings();
    const delay = within(panel).getByRole('spinbutton', { name: 'Wait after typing (milliseconds)' });
    fireEvent.change(delay, { target: { value: '1500' } });
    fireEvent.blur(delay);
    expect(loadSearchSettings(tableId).debounceMs).toBe(1500);

    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('table-search-settings')).toBeNull());
    type('person 2');
    await wait(900);
    expect(fetchRows).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(lastCall(fetchRows)).toMatchObject({ search: 'person 2' });
  });

  it('holds a delay to the allowed range, commits on Enter and treats an empty box as the default', async () => {
    const { tableId } = setup();
    const panel = await openSettings();
    const delay = within(panel).getByRole('spinbutton', { name: 'Wait after typing (milliseconds)' });

    fireEvent.change(delay, { target: { value: '5' } });
    fireEvent.blur(delay);
    expect(delay).toHaveValue(200);
    expect(loadSearchSettings(tableId).debounceMs).toBe(200);

    fireEvent.change(delay, { target: { value: '99999' } });
    fireEvent.keyDown(delay, { key: 'Enter' });
    expect(delay).toHaveValue(5000);

    fireEvent.keyDown(delay, { key: 'a' });
    expect(loadSearchSettings(tableId).debounceMs).toBe(5000);

    fireEvent.change(delay, { target: { value: '' } });
    fireEvent.blur(delay);
    expect(delay).toHaveValue(800);
  });

  it('with the Enter switch on, typing does not search; Enter and the search icon do', async () => {
    const { fetchRows, tableId } = setup();
    await screen.findByText('Person 1');
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull();

    const panel = await openSettings();
    fireEvent.click(within(panel).getByRole('switch', { name: 'Search only on Enter or the search icon' }));
    expect(loadSearchSettings(tableId).submitOnly).toBe(true);
    expect(within(panel).getByRole('spinbutton', { name: 'Wait after typing (milliseconds)' })).toBeDisabled();
    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('table-search-settings')).toBeNull());

    type('person 3');
    await wait(1100);
    expect(fetchRows).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(searchBox(), { key: 'a' });
    expect(fetchRows).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2));
    expect(lastCall(fetchRows)).toMatchObject({ search: 'person 3', page: 1 });

    type('person 4');
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(3));
    expect(lastCall(fetchRows)).toMatchObject({ search: 'person 4' });
  });

  it('keeps Enter from doing anything when the table searches by itself', async () => {
    const { fetchRows } = setup();
    await screen.findByText('Person 1');
    type('person 5');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await wait(200);
    expect(fetchRows).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2), { timeout: 3000 });
  });

  it('clears the search at once, without waiting for the delay', async () => {
    const { fetchRows } = setup();
    await screen.findByText('Person 1');
    type('person 6');
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2), { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(3));
    expect(lastCall(fetchRows)).toMatchObject({ search: '' });
    expect(searchBox()).toHaveValue('');
  });

  it('remembers the settings the next time the table opens', async () => {
    const first = setup(null, 'remembered');
    const panel = await openSettings();
    fireEvent.click(within(panel).getByRole('switch', { name: 'Search only on Enter or the search icon' }));
    first.unmount();

    setup(null, 'remembered');
    expect(await screen.findByRole('button', { name: 'Search' })).toBeInTheDocument();
  });
});

describe('AI search', () => {
  const turnOn = async () => {
    const panel = await openSettings();
    fireEvent.click(within(panel).getByRole('switch', { name: 'AI search' }));
    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('table-search-settings')).toBeNull());
  };

  it('is offered only where the console provides it, and makes searching wait for Enter or the icon', async () => {
    const api = { interpret: vi.fn(async () => result()) };
    const { tableId } = setup(api);
    const panel = await openSettings();
    const ai = within(panel).getByRole('switch', { name: 'AI search' });
    const enter = within(panel).getByRole('switch', { name: 'Search only on Enter or the search icon' });
    expect(enter).not.toBeDisabled();

    fireEvent.click(ai);
    expect(loadSearchSettings(tableId).ai).toBe(true);
    expect(enter).toBeChecked();
    expect(enter).toBeDisabled();
  });

  it('turns the words into the table’s filters and says what it understood', async () => {
    const api = { interpret: vi.fn(async () => result({ search: 'asha' })) };
    const { fetchRows, tableId } = setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('pending of asha');
    await wait(1000);
    expect(fetchRows).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(lastCall(fetchRows)).toMatchObject({ search: 'asha', filters: [{ field: 'status', op: 'in', values: ['PENDING'] }] }));
    expect(api.interpret).toHaveBeenCalledWith({
      table: tableId,
      text: 'pending of asha',
      columns: [
        { field: 'name', label: 'Name', type: 'text' },
        { field: 'status', label: 'Status', type: 'enum', options: columns[1].type === 'enum' ? columns[1].options : [] },
      ],
    });
    expect(await screen.findByTestId('table-search-notice')).toHaveTextContent('Pending people');
    expect(searchBox()).toHaveValue('pending of asha');
    expect(lastCall(fetchRows)).toMatchObject({ page: 1 });
  });

  it('shows that it is working while the model thinks, and the box is locked meanwhile', async () => {
    let finish: (value: TableAiSearchResult) => void = () => undefined;
    const api = { interpret: vi.fn(() => new Promise<TableAiSearchResult>((resolve) => (finish = resolve))) };
    setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('pending');
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByTestId('table-search-notice')).toHaveTextContent('Understanding your search…');
    expect(searchBox()).toBeDisabled();

    await act(async () => finish(result()));
    await waitFor(() => expect(screen.getByTestId('table-search-notice')).toHaveTextContent('Pending people'));
    expect(searchBox()).not.toBeDisabled();
  });

  it('searches the words as plain text, and says so, when AI is not available', async () => {
    const api = { interpret: vi.fn(async () => Promise.reject(new Error('AI is switched off'))) };
    const { fetchRows } = setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('person 7');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(lastCall(fetchRows)).toMatchObject({ search: 'person 7', filters: [] }));
    expect(screen.getByTestId('table-search-notice')).toHaveTextContent('AI search is not available right now, so “person 7” was searched as plain text.');
    expect(searchBox()).not.toBeDisabled();
  });

  it('searches the words as plain text when the AI found nothing to filter by', async () => {
    const api = { interpret: vi.fn(async () => result({ filters: [], search: '', summary: '' })) };
    const { fetchRows } = setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('person 8');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(lastCall(fetchRows)).toMatchObject({ search: 'person 8' }));
    expect(screen.getByTestId('table-search-notice')).toHaveTextContent('AI found no filter in “person 8”, so it was searched as plain text.');
  });

  it('ignores a filter on a column the table does not have', async () => {
    const api = { interpret: vi.fn(async () => result({ filters: [{ field: 'password', op: 'eq', value: 'x' }], search: '' })) };
    const { fetchRows } = setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('person 9');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(lastCall(fetchRows)).toMatchObject({ search: 'person 9' }));
    expect(lastCall(fetchRows)?.filters).toEqual([]);
  });

  it('applies a keyword-only answer with no summary and shows no notice', async () => {
    const api = { interpret: vi.fn(async () => result({ filters: [], search: 'Person 10', summary: '' })) };
    const { fetchRows } = setup(api);
    await screen.findByText('Person 1');
    await turnOn();

    type('the tenth person');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await waitFor(() => expect(lastCall(fetchRows)).toMatchObject({ search: 'Person 10' }));
    expect(screen.queryByTestId('table-search-notice')).toBeNull();
  });

  it('searches an empty box as an ordinary clear, without asking the AI', async () => {
    const api = { interpret: vi.fn(async () => result()) };
    setup(api);
    await screen.findByText('Person 1');
    await turnOn();
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await wait(100);
    expect(api.interpret).not.toHaveBeenCalled();
  });

  it('drops an answer that arrives after the table is gone, whether it answers or fails', async () => {
    const settle: Array<{ ok: () => void; fail: () => void }> = [];
    const api = {
      interpret: vi.fn(
        () =>
          new Promise<TableAiSearchResult>((resolve, reject) => {
            settle.push({ ok: () => resolve(result()), fail: () => reject(new Error('gone')) });
          }),
      ),
    };
    for (const outcome of ['ok', 'fail'] as const) {
      const { fetchRows, unmount } = setup(api, `gone-${outcome}`);
      await screen.findByText('Person 1');
      await turnOn();
      type('pending');
      fireEvent.keyDown(searchBox(), { key: 'Enter' });
      await waitFor(() => expect(settle).toHaveLength(outcome === 'ok' ? 1 : 2));
      const calls = fetchRows.mock.calls.length;
      unmount();
      await act(async () => settle[settle.length - 1][outcome]());
      expect(fetchRows).toHaveBeenCalledTimes(calls);
    }
  });

  it('forgets what the last AI search said when the search is cleared', async () => {
    const api = { interpret: vi.fn(async () => result()) };
    setup(api);
    await screen.findByText('Person 1');
    await turnOn();
    type('pending');
    fireEvent.keyDown(searchBox(), { key: 'Enter' });
    await screen.findByText('Pending people');

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.queryByTestId('table-search-notice')).toBeNull());
    expect(searchBox()).toHaveValue('');
  });
});
