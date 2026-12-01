import '../helpers/agGridEnv';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import WaLogsDialog from '@/components/wa-shared/WaLogsDialog';
import { buildLogColumns } from '@/components/wa-shared/WaLogsDialog/logColumns';
import {
  WA_EXPLAIN_GATEWAY_LOG,
  WA_GATEWAY_LOGS,
  WA_PAUSE_ALL_BROADCASTS,
  WA_RESOLVE_GATEWAY_LOGS,
  type WaGatewayLogRow,
} from '@/components/wa-shared/waOps.gql';
import { WA_CONNECT } from '@/components/wa-shared/waAccounts.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { englishT } from '../helpers/englishT';
import { gatewayLog, opsMock, pageMock, recordingMock, waAccount } from './fixtures';

const { grid } = vi.hoisted(() => ({
  grid: { onRowClick: null, selection: null } as {
    onRowClick: ((row: unknown) => void) | null;
    selection: { onChange: (rows: unknown[]) => void } | null;
  },
}));
// The real table, with the handlers AG Grid never fires in jsdom kept for the test.
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    grid.onRowClick = props.onRowClick as typeof grid.onRowClick;
    grid.selection = props.selection as typeof grid.selection;
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable };
});

const renderLogs = async (rows: WaGatewayLogRow[], mocks: MockedResponse[] = []) => {
  const logs = pageMock(WA_GATEWAY_LOGS, 'waGatewayLogs', rows);
  const onClose = vi.fn();
  renderWithApollo(
    <>
      <WaLogsDialog open onClose={onClose} />
      <NotifyHost />
    </>,
    [opsMock(), logs.mock, ...mocks],
  );
  const dialog = within(await screen.findByRole('dialog', { name: 'Gateway logs' }));
  if (rows.length > 0) await dialog.findByText(rows[0].message);
  return { dialog, inputs: logs.inputs, onClose };
};
const openRow = async (log: WaGatewayLogRow) => {
  act(() => grid.onRowClick?.(log));
  return within(await screen.findByRole('dialog', { name: log.message }));
};

beforeEach(() => {
  window.localStorage.clear();
});

describe('the gateway log table', () => {
  it('opens on open logs, newest first, and can show handled ones or all', async () => {
    const { dialog, inputs } = await renderLogs([gatewayLog()]);
    expect(inputs()[0]).toMatchObject({
      sort_by: 'last_at',
      sort_dir: 'desc',
      filters: [{ field: 'is_open', op: 'is_true', value: null, values: null }],
    });
    expect(dialog.getByText('Error')).toBeInTheDocument();
    expect(dialog.getByText('Connection')).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: 'Handled' }));
    await waitFor(() => expect(inputs().at(-1)).toMatchObject({ filters: [{ field: 'is_open', op: 'is_false', value: null, values: null }] }));
    fireEvent.click(dialog.getByRole('button', { name: 'All' }));
    await waitFor(() => expect(inputs().at(-1)).toMatchObject({ filters: [] }));
  });

  it('marks the ticked open logs as handled with a note, and reads the table again', async () => {
    const resolve = recordingMock(WA_RESOLVE_GATEWAY_LOGS, { data: { waResolveGatewayLogs: 2 } });
    const rows = [gatewayLog(), gatewayLog({ id: 'log-2', message: 'A message could not be sent.' })];
    const { dialog, inputs } = await renderLogs(rows, [resolve.mock]);
    expect(dialog.getByRole('button', { name: 'Mark 0 as handled' })).toBeDisabled();

    act(() => grid.selection?.onChange([...rows, gatewayLog({ id: 'log-3', resolved_at: '2026-11-30T09:00:00.000Z' })]));
    fireEvent.click(dialog.getByRole('button', { name: 'Mark 2 as handled' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Mark 2 logs as handled' }));
    fireEvent.change(confirm.getByTestId('wa-resolve-note'), { target: { value: 'Linked again' } });
    const before = inputs().length;
    fireEvent.click(confirm.getByTestId('wa-resolve-submit'));

    expect(await screen.findByTestId('notify-success')).toHaveTextContent('2 logs marked as handled');
    expect(resolve.seen).toHaveBeenCalledWith({ ids: ['log-1', 'log-2'], note: 'Linked again' });
    await waitFor(() => expect(inputs().length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mark 2 logs as handled' })).toBeNull());
  });

  it('claims no log when the server answers without a count', async () => {
    const { dialog } = await renderLogs([gatewayLog()], [recordingMock(WA_RESOLVE_GATEWAY_LOGS, { data: { waResolveGatewayLogs: null } }).mock]);
    act(() => grid.selection?.onChange([gatewayLog()]));
    fireEvent.click(dialog.getByRole('button', { name: 'Mark 1 as handled' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Mark 1 log as handled' })).getByTestId('wa-resolve-submit'));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('0 logs marked as handled');
  });

  it('says there are no logs when the server answers with no page', async () => {
    renderWithApollo(<WaLogsDialog open onClose={vi.fn()} />, [
      opsMock(),
      { request: { query: WA_GATEWAY_LOGS, variables: () => true }, result: { data: { waGatewayLogs: null } }, maxUsageCount: Number.POSITIVE_INFINITY },
    ]);
    expect(await screen.findByText('No logs here. That is good news.')).toBeInTheDocument();
  });

  it('keeps the note open with the reason when marking fails, and forgets the reason on Cancel', async () => {
    const { dialog } = await renderLogs([gatewayLog()], [
      { request: { query: WA_RESOLVE_GATEWAY_LOGS, variables: () => true }, error: new Error('This log is no longer here.') },
    ]);
    act(() => grid.selection?.onChange([gatewayLog()]));
    fireEvent.click(dialog.getByRole('button', { name: 'Mark 1 as handled' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Mark 1 log as handled' }));
    fireEvent.click(confirm.getByTestId('wa-resolve-submit'));
    expect(await confirm.findByText('This log is no longer here.')).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mark 1 log as handled' })).toBeNull());
  });

  it('closes', async () => {
    const { dialog, onClose } = await renderLogs([]);
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('one gateway log', () => {
  it('restarts the connection when that is what to do', async () => {
    const connect = recordingMock(WA_CONNECT, { data: { waConnect: waAccount({ status: 'CONNECTING' }) } });
    await renderLogs([gatewayLog()], [connect.mock]);
    const detail = await openRow(gatewayLog());
    expect(detail.getByText('Error: session is not active (409)')).toBeInTheDocument();
    expect(detail.getByText(/Seen 4 times, last on/)).toBeInTheDocument();
    expect(detail.getByText('Restart the connection')).toBeInTheDocument();
    fireEvent.click(detail.getByRole('button', { name: 'Restart the connection now' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('The connection is restarting.');
    expect(connect.seen).toHaveBeenCalledWith({ restart: true, account_id: null });
  });

  it('restarts the account the log is about', async () => {
    const connect = recordingMock(WA_CONNECT, { data: { waConnect: waAccount({ id: 'a1', status: 'CONNECTING' }) } });
    const log = gatewayLog({ account_id: 'a1' });
    await renderLogs([log], [connect.mock]);
    const detail = await openRow(log);
    fireEvent.click(detail.getByRole('button', { name: 'Restart the connection now' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('The connection is restarting.');
    expect(connect.seen).toHaveBeenCalledWith({ restart: true, account_id: 'a1' });
  });

  it('pauses every bulk send for a restricted number', async () => {
    const pause = recordingMock(WA_PAUSE_ALL_BROADCASTS, { data: { waPauseAllBroadcasts: 1 } });
    const log = gatewayLog({ action: 'PAUSE_SENDING', code: 'ACCOUNT_RESTRICTED', message: 'WhatsApp restricted this number.' });
    await renderLogs([log], [pause.mock]);
    const detail = await openRow(log);
    fireEvent.click(detail.getByRole('button', { name: 'Pause all bulk sends now' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('1 bulk send paused');
  });

  it('claims no paused send when the server answers without a count', async () => {
    const log = gatewayLog({ action: 'PAUSE_SENDING', code: 'ACCOUNT_RESTRICTED', message: 'WhatsApp restricted this number.' });
    await renderLogs([log], [recordingMock(WA_PAUSE_ALL_BROADCASTS, { data: { waPauseAllBroadcasts: null } }).mock]);
    const detail = await openRow(log);
    fireEvent.click(detail.getByRole('button', { name: 'Pause all bulk sends now' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('0 bulk sends paused');
  });

  it('only advises when there is nothing a button can do', async () => {
    const log = gatewayLog({ action: 'WAIT', level: 'WARNING', detail: '', code: 'RATE_LIMITED', message: 'Slow down.' });
    await renderLogs([log]);
    const detail = await openRow(log);
    expect(detail.getByText('Wait a while, it clears by itself')).toBeInTheDocument();
    expect(detail.getByText('The gateway gave no more details.')).toBeInTheDocument();
    expect(detail.queryByRole('button', { name: /now$/ })).toBeNull();
  });

  it('says why an action failed', async () => {
    await renderLogs([gatewayLog()], [{ request: { query: WA_CONNECT, variables: () => true }, error: new Error('The gateway could not be reached') }]);
    const detail = await openRow(gatewayLog());
    fireEvent.click(detail.getByRole('button', { name: 'Restart the connection now' }));
    expect(await detail.findByText('The gateway could not be reached')).toBeInTheDocument();
    fireEvent.click(within(detail.getByRole('alert')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(detail.queryByRole('alert')).toBeNull());
  });

  it('asks AI what the log means and shows the answer', async () => {
    const explain = recordingMock(WA_EXPLAIN_GATEWAY_LOG, {
      data: { waExplainGatewayLog: gatewayLog({ ai_advice: 'The phone went offline. Open WhatsApp on it.' }) },
    });
    await renderLogs([gatewayLog()], [explain.mock]);
    const detail = await openRow(gatewayLog());
    fireEvent.click(detail.getByRole('button', { name: 'Explain with AI' }));
    expect(await detail.findByText('The phone went offline. Open WhatsApp on it.')).toBeInTheDocument();
    expect(explain.seen).toHaveBeenCalledWith({ id: 'log-1' });
    expect(detail.getByRole('button', { name: 'Explain again' })).toBeInTheDocument();
  });

  it('is marked as handled from its own panel, which then closes', async () => {
    const resolve = recordingMock(WA_RESOLVE_GATEWAY_LOGS, { data: { waResolveGatewayLogs: 1 } });
    await renderLogs([gatewayLog()], [resolve.mock]);
    const detail = await openRow(gatewayLog());
    fireEvent.click(detail.getByRole('button', { name: 'Mark as handled' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Mark 1 log as handled' }));
    fireEvent.click(confirm.getByTestId('wa-resolve-submit'));
    await waitFor(() => expect(resolve.seen).toHaveBeenCalledWith({ ids: ['log-1'], note: null }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'The session is not ready.' })).toBeNull());
  });

  it('says who handled it, or that it went away by itself', async () => {
    const byPerson = gatewayLog({ resolved_at: '2026-11-30T09:00:00.000Z', resolved_by_name: 'Asha Rao', resolved_note: 'Linked again' });
    await renderLogs([byPerson]);
    const detail = await openRow(byPerson);
    expect(detail.getByText(/Handled by Asha Rao on/)).toBeInTheDocument();
    expect(detail.getByText('Linked again')).toBeInTheDocument();
    expect(detail.queryByRole('button', { name: 'Mark as handled' })).toBeNull();

    fireEvent.click(detail.getByRole('button', { name: 'Close' }));
    const auto = gatewayLog({ message: 'It came back.', resolved_at: '2026-11-30T09:00:00.000Z', resolved_note: 'AUTO' });
    const second = await openRow(auto);
    expect(second.getByText(/Closed by itself on/)).toBeInTheDocument();
    expect(second.getByText('The problem went away.')).toBeInTheDocument();
  });

  it('closes on Escape, with the table still open behind it', async () => {
    const { onClose } = await renderLogs([gatewayLog()]);
    const name = gatewayLog().message;
    await openRow(gatewayLog());
    fireEvent.keyDown(screen.getByRole('dialog', { name }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());
    expect(await screen.findByRole('dialog', { name: 'Gateway logs' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('names an unknown person when the server kept no name', async () => {
    const log = gatewayLog({ resolved_at: '2026-11-30T09:00:00.000Z' });
    await renderLogs([log]);
    expect((await openRow(log)).getByText(/Handled by Unknown on/)).toBeInTheDocument();
  });
});

describe('buildLogColumns', () => {
  const column = (field: string) => buildLogColumns(englishT()).find((item) => item.field === field);

  it('says open or handled in words, and leaves that filter to the switch above the table', () => {
    expect(column('is_open')?.valueGetter?.(gatewayLog())).toBe('Open');
    expect(column('is_open')?.valueGetter?.(gatewayLog({ resolved_at: '2026-11-30T09:00:00.000Z' }))).toBe('Handled');
    expect(column('is_open')).toMatchObject({ sortable: false, filterable: false });
  });

  it('offers every level and source as a filter', () => {
    const options = (field: string) => {
      const found = column(field);
      return found?.type === 'enum' ? found.options.map((option) => option.label) : [];
    };
    expect(options('level')).toEqual(['Error', 'Warning', 'Info']);
    expect(options('source')).toEqual(['Connection', 'Sending', 'Extraction', 'Reading messages', 'Bulk send', 'Gateway']);
  });
});
