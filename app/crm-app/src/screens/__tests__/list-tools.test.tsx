import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';

import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { ListToolsButton, TickBar, useRowTicks, type ListSource } from '@/features/list-tools';
import * as jobDocs from '@/graphql/backgroundJobs';
import * as docs from '@/graphql/listTools';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
interface Row {
  id: string;
  name: string;
}
const rows: Row[] = [
  { id: 'l1', name: 'Grand, Hall' },
  { id: 'l2', name: '=HYPERLINK("x")' },
];
const source = (o: Partial<ListSource<Row>> = {}): ListSource<Row> => ({
  id: 'crm-venue-leads',
  label: 'Venue Leads',
  columns: [{ header: 'Name', value: (row) => row.name }],
  rows,
  total: 3,
  fetchPage: jest.fn(async (page: number) => ({
    rows: page === 1 ? [...rows, { id: 'l3', name: 'Lawn' }] : [],
  })),
  table: { name: 'venueLeadsTable', variables: { query: { search: 'hall' } } },
  ...o,
});

const changes = {
  total: 40,
  rows: [
    {
      id: 'c1',
      doc_id: 'l1',
      action: 'UPDATE',
      field: 'city',
      old_value: '',
      new_value: 'Pune',
      actor_name: 'Priya',
      actor_email: 'p@duncit.com',
      created_at: '2026-12-01T10:00:00.000Z',
    },
  ],
};
let access: { token: string | null; base_url: string };

beforeEach(() => {
  jest.clearAllMocks();
  useJobsStore.setState({ deletable: new Set(['venueLeadsTable']), jobs: [], notice: null });
  access = { token: 'tok', base_url: 'https://server.duncit.com/table-api' };
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  request.mockImplementation(async (doc: unknown) => {
    if (doc === docs.CrmAppTableChangeLogsDocument) return { tableChangeLogs: changes };
    if (doc === docs.CrmAppTableApiAccessDocument) return { myTableApiAccess: access };
    if (doc === jobDocs.CrmAppStartBulkDeleteDocument)
      return { startBulkDelete: { id: 'j1', status: 'RUNNING' } };
    if (doc === jobDocs.CrmAppBackgroundJobsDocument) return { myBackgroundJobs: [] };
    throw new Error('unexpected operation');
  });
});

const openTools = (s = source(), onChanged?: () => void) => {
  renderWithTheme(<ListToolsButton source={s} onChanged={onChanged} testID="tools" />);
  fireEvent.press(screen.getByTestId('tools-open'));
};
const written = () => (FileSystem.writeAsStringAsync as jest.Mock).mock.calls.at(-1) as string[];

describe('download', () => {
  it('shares the loaded rows as CSV, quoted and never a formula', async () => {
    openTools();
    fireEvent.press(screen.getByTestId('tools-download-loaded-csv'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    const [uri, text] = written();
    expect(uri).toBe('file:///cache/crm-venue-leads-loaded.csv');
    expect(text).toBe('﻿Name\r\n"Grand, Hall"\r\n"\'=HYPERLINK(""x"")"');
  });

  it('reads every match for "all", as JSON', async () => {
    const s = source();
    openTools(s);
    fireEvent.press(screen.getByTestId('tools-download-all-json'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(s.fetchPage).toHaveBeenCalledWith(1, 100);
    expect(JSON.parse(written()[1] ?? '[]')).toHaveLength(3);
  });

  it('says when the phone cannot share, and when the rows cannot be read', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    openTools();
    fireEvent.press(screen.getByTestId('tools-download-loaded-csv'));
    expect(await screen.findByText('This phone cannot share files.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('tools-notice-close'));
    fireEvent.press(screen.getByTestId('tools-open'));
    screen.unmount();

    openTools(source({ fetchPage: jest.fn().mockRejectedValue(new Error('offline')) }));
    fireEvent.press(screen.getByTestId('tools-download-all-csv'));
    expect(
      await screen.findByText('The download could not be prepared. Please try again.'),
    ).toBeOnTheScreen();
  });

  it('has nothing to download from an empty list, and no table tools without a server table', () => {
    openTools(source({ total: 0, rows: [], table: undefined }));
    expect(screen.getByTestId('tools-download-all-csv').props['aria-disabled']).toBe(true);
    expect(screen.queryByTestId('tools-changes')).toBeNull();
    expect(screen.queryByTestId('tools-api')).toBeNull();
    expect(screen.queryByTestId('tools-delete-all')).toBeNull();
  });
});

describe('change log', () => {
  it('lists who changed what, filtered by action', async () => {
    openTools();
    fireEvent.press(screen.getByTestId('tools-changes'));
    expect(await screen.findByTestId('change-c1')).toBeOnTheScreen();
    expect(screen.getByText('Priya')).toBeOnTheScreen();
    expect(screen.getByText('Pune')).toBeOnTheScreen();
    expect(screen.getByTestId('change-log-more')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('change-log-action-DELETE'));
    await waitFor(() =>
      expect(request).toHaveBeenLastCalledWith(
        docs.CrmAppTableChangeLogsDocument,
        expect.objectContaining({
          table: 'venueLeadsTable',
          variables: '{"query":{"search":"hall"}}',
          query: expect.objectContaining({
            filters: [{ field: 'action', op: 'in', values: ['DELETE'] }],
          }),
        }),
      ),
    );
  });
});

describe('GET API', () => {
  it('copies the link of the view with the person’s token', async () => {
    openTools();
    fireEvent.press(screen.getByTestId('tools-api'));
    expect(await screen.findByTestId('table-api-url')).toHaveTextContent(
      'GET https://server.duncit.com/table-api/venueLeadsTable?token=tok&search=hall',
    );
    fireEvent.press(screen.getByTestId('table-api-copy'));
    expect(await screen.findByTestId('table-api-copied')).toBeOnTheScreen();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      'https://server.duncit.com/table-api/venueLeadsTable?token=tok&search=hall',
    );
  });

  it('asks for a token first, and reports a refused copy', async () => {
    access = { token: null, base_url: 'https://server.duncit.com/table-api' };
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    openTools();
    fireEvent.press(screen.getByTestId('tools-api'));
    expect(await screen.findByText(/You do not have a table API token yet/)).toBeOnTheScreen();
    expect(screen.getByTestId('table-api-url')).toHaveTextContent(/token=YOUR_TOKEN/);
    fireEvent.press(screen.getByTestId('table-api-copy'));
    expect(await screen.findByText('Could not copy the URL')).toBeOnTheScreen();
  });
});

describe('bulk delete', () => {
  it('asks first, says how many, and hands the delete to the server', async () => {
    const onChanged = jest.fn();
    openTools(source(), onChanged);
    fireEvent.press(screen.getByTestId('tools-delete-all'));
    expect(screen.getByText('Delete all 3 matching rows?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('bulk-delete-dialog-confirm'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledWith(
      jobDocs.CrmAppStartBulkDeleteDocument,
      expect.objectContaining({
        input: expect.objectContaining({ mode: 'ALL', table: 'venueLeadsTable', ids: null }),
      }),
    );
  });

  it('is not offered where the server does not allow it', () => {
    useJobsStore.setState({ deletable: new Set() });
    openTools();
    expect(screen.queryByTestId('tools-delete-all')).toBeNull();
  });
});

describe('ticked rows', () => {
  it('counts, selects the loaded ones, clears, and starts over on another view', () => {
    const { result, rerender } = renderHook(({ view }: { view: string }) => useRowTicks(view), {
      initialProps: { view: 'a' },
    });
    act(() => result.current.toggle('l1'));
    act(() => result.current.toggle('l2'));
    act(() => result.current.toggle('l1'));
    expect(result.current.ids).toEqual(['l2']);
    act(() => result.current.setAll(['l1', 'l2']));
    expect(result.current.count).toBe(2);
    rerender({ view: 'b' });
    expect(result.current.count).toBe(0);
    act(() => result.current.toggle('l3'));
    expect(result.current.has('l3')).toBe(true);
    act(() => result.current.clear());
    expect(result.current.count).toBe(0);
  });

  function Ticked({ ids, onStarted }: Readonly<{ ids: string[]; onStarted?: () => void }>) {
    const ticks = useRowTicks('view');
    return (
      <>
        <TickBar
          ticks={ticks}
          loadedIds={['l1', 'l2']}
          table={{ name: 'venueLeadsTable', variables: {} }}
          label="Venue Leads"
          onStarted={onStarted}
          testID="ticks"
        />
        <ListToolsButton
          source={source()}
          actions={[
            { key: 'tick', label: 'tick', icon: 'check', onPress: () => ticks.setAll(ids) },
          ]}
          testID="tools"
        />
      </>
    );
  }
  const tick = (ids: string[], onStarted?: () => void) => {
    renderWithTheme(<Ticked ids={ids} onStarted={onStarted} />);
    expect(screen.queryByTestId('ticks')).toBeNull();
    fireEvent.press(screen.getByTestId('tools-open'));
    fireEvent.press(screen.getByTestId('tools-tick'));
  };

  it('deletes the ticked rows after a confirm and lets go of them', async () => {
    const onStarted = jest.fn();
    tick(['l1'], onStarted);
    expect(screen.getByText('1 selected')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ticks-all'));
    fireEvent.press(screen.getByTestId('ticks-delete'));
    expect(screen.getByText('Delete 2 rows?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('bulk-delete-dialog-confirm'));
    await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledWith(
      jobDocs.CrmAppStartBulkDeleteDocument,
      expect.objectContaining({
        input: expect.objectContaining({ mode: 'SELECTED', ids: ['l1', 'l2'] }),
      }),
    );
    expect(screen.queryByTestId('ticks')).toBeNull();
  });

  it('keeps the rows ticked and says why when the delete is refused', async () => {
    tick(['l1', 'l2']);
    request.mockRejectedValue(new Error('Access Denied'));
    fireEvent.press(screen.getByTestId('ticks-delete'));
    fireEvent.press(screen.getByTestId('bulk-delete-dialog-confirm'));
    expect(await screen.findByTestId('bulk-delete-dialog-error')).toHaveTextContent(
      'Access Denied',
    );
    fireEvent.press(screen.getByTestId('bulk-delete-dialog-cancel'));
    fireEvent.press(screen.getByTestId('ticks-clear'));
    expect(screen.queryByTestId('ticks')).toBeNull();
  });
});
