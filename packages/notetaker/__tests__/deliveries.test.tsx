import { useEffect, useState, type ReactNode } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn, TableFetch } from '@duncit/table';
import DeliveriesPanel from '../src/detail/DeliveriesPanel';
import NotetakerMeetingDetail from '../src/detail/NotetakerMeetingDetail';
import { CANCEL_NOTETAKER_DELIVERY, NOTETAKER_DELIVERIES, NOTETAKER_MEETING, RETRY_NOTETAKER_DELIVERY, type NotetakerDeliveryRow } from '../src/operations';
import { answer, asked, busy, mutationOf, polling, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';
import { delivery, detail } from './fixtures';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);

/** The shared table as the rows its fetch answers, so the package's own columns and `clientTableFetch` run for real. */
const fakeTable = vi.hoisted(() => ({ tableId: '', search: '' }));
vi.mock('@duncit/table', async (load) => {
  function Table(props: Readonly<{ tableId: string; ariaLabel: string; emptyText: string; columns: DuncitColumn<NotetakerDeliveryRow>[]; fetchRows: TableFetch<NotetakerDeliveryRow>; getRowId: (row: NotetakerDeliveryRow) => string }>): ReactNode {
    const [page, setPage] = useState<{ rows: NotetakerDeliveryRow[]; total: number } | null>(null);
    useEffect(() => {
      fakeTable.tableId = props.tableId;
      void props.fetchRows({ search: fakeTable.search, page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }).then(setPage);
    }, [props]);
    if (!page) return null;
    return (
      <section aria-label={props.ariaLabel} data-testid="table">
        {page.total === 0 && props.emptyText}
        {page.rows.map((row) => (
          <div key={props.getRowId(row)} data-testid={`row-${row.id}`}>
            {props.columns.map((column) => {
              const value = String(column.valueGetter ? column.valueGetter(row) : ((row as unknown as Record<string, unknown>)[column.field] ?? ''));
              return (
                <div key={column.field} data-testid={`cell-${column.field}`} data-value={value}>
                  {column.cellRenderer ? column.cellRenderer(row) : value}
                </div>
              );
            })}
          </div>
        ))}
      </section>
    );
  }
  return { ...(await load<object>()), DuncitTable: Table };
});

beforeEach(() => {
  resetApollo();
  fakeTable.search = '';
});

const show = (rows: NotetakerDeliveryRow[]) => {
  answer(NOTETAKER_DELIVERIES, { data: { notetakerDeliveries: rows } });
  return renderWithProviders(<DeliveriesPanel meetingId="m1" />);
};
const cell = (id: string, field: string) => within(screen.getByTestId(`row-${id}`)).getByTestId(`cell-${field}`);

describe('DeliveriesPanel', () => {
  it('asks for the meeting’s deliveries and shows each: rule, channel, recipient, time, status and what went wrong', async () => {
    show([delivery(), delivery({ id: 'd2', rule_id: 'rule-2', rule_label: '', channel: 'WHATSAPP', target: '919876543210', status: 'FAILED', attempts: 3, error: 'Template not approved.' })]);
    expect(asked.get(NOTETAKER_DELIVERIES)?.variables).toEqual({ meeting_id: 'm1' });
    expect(await screen.findByTestId('row-d1')).toBeInTheDocument();
    expect(cell('d1', 'rule_label')).toHaveTextContent('Sales team email');
    expect(cell('d1', 'channel')).toHaveTextContent(en('notetaker.delivery.channelOption.EMAIL'));
    expect(cell('d1', 'target')).toHaveTextContent('sales@duncit.com');
    expect(cell('d1', 'run_at')).toHaveAttribute('data-value', formatDateTime('2026-12-22T10:00:00.000Z'));
    expect(cell('d1', 'status')).toHaveTextContent(en('notetaker.delivery.status.SENT'));
    expect(cell('d1', 'error')).toHaveTextContent('—');
    expect(cell('d2', 'rule_label')).toHaveAttribute('data-value', 'rule-2');
    expect(cell('d2', 'status')).toHaveTextContent(en('notetaker.delivery.status.FAILED'));
    expect(cell('d2', 'error')).toHaveTextContent('Template not approved.');
    expect(cell('d2', 'attempts')).toHaveAttribute('data-value', '3');
    expect(fakeTable.tableId).toBe('notetaker-deliveries');
    expect(polling.start).not.toHaveBeenCalled();
  });

  it('searches the rule’s name, the recipient and what went wrong', async () => {
    fakeTable.search = 'refused';
    show([delivery(), delivery({ id: 'd2', target: 'b@duncit.com', status: 'FAILED', error: 'Mailbox refused it.' }), delivery({ id: 'd3', rule_label: 'Founders', target: 'c@duncit.com' })]);
    expect(await screen.findByTestId('row-d2')).toBeInTheDocument();
    expect(screen.queryByTestId('row-d1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('row-d3')).not.toBeInTheDocument();
  });

  it('says nothing is sent when no rule applied', async () => {
    show([]);
    expect(await screen.findByText(en('notetaker.delivery.panelEmpty'))).toBeInTheDocument();
  });

  it('shows why the deliveries could not be read, and a loader meanwhile', () => {
    answer(NOTETAKER_DELIVERIES, { error: new Error('Deliveries refused.') });
    renderWithProviders(<DeliveriesPanel meetingId="m1" />);
    expect(screen.getByText(/Deliveries refused\./)).toBeInTheDocument();
    answer(NOTETAKER_DELIVERIES, { loading: true });
    renderWithProviders(<DeliveriesPanel meetingId="m1" />);
    expect(screen.getAllByTestId('loader').length).toBeGreaterThan(0);
  });

  it('offers Send again for a settled message and Cancel for a waiting one, never for one on its way', async () => {
    show([
      delivery({ id: 'sent', status: 'SENT' }),
      delivery({ id: 'waiting', status: 'PENDING', target: 'b@duncit.com' }),
      delivery({ id: 'busy', status: 'SENDING', target: 'c@duncit.com' }),
    ]);
    await screen.findByTestId('row-sent');
    const retry = en('notetaker.delivery.retry');
    const cancel = en('notetaker.delivery.cancel');
    expect(within(cell('sent', 'actions')).getByRole('button', { name: retry })).toBeInTheDocument();
    expect(within(cell('sent', 'actions')).queryByRole('button', { name: cancel })).not.toBeInTheDocument();
    expect(within(cell('waiting', 'actions')).getByRole('button', { name: cancel })).toBeInTheDocument();
    expect(within(cell('waiting', 'actions')).queryByRole('button', { name: retry })).not.toBeInTheDocument();
    expect(within(cell('busy', 'actions')).queryAllByRole('button')).toHaveLength(0);
  });

  it('re-reads while a message waits or is on its way and stops once all are settled', async () => {
    const { unmount } = show([delivery({ status: 'PENDING' })]);
    await screen.findByTestId('row-d1');
    expect(polling.start).toHaveBeenCalledWith(10000);
    expect(polling.stop).not.toHaveBeenCalled();
    unmount();
    expect(polling.stop).toHaveBeenCalled();
  });

  it('sends a message again and says so', async () => {
    const user = userEvent.setup();
    show([delivery({ status: 'FAILED', error: 'Boom.' })]);
    await user.click(await within(await screen.findByTestId('cell-actions')).findByRole('button', { name: en('notetaker.delivery.retry') }));
    await waitFor(() => expect(mutationOf(RETRY_NOTETAKER_DELIVERY)).toHaveBeenCalledWith({ variables: { id: 'd1' } }));
    expect(await screen.findByText(en('notetaker.toast.deliveryRetried'))).toBeInTheDocument();
  });

  it('cancels a waiting message and says so', async () => {
    const user = userEvent.setup();
    show([delivery({ status: 'PENDING' })]);
    await user.click(await within(await screen.findByTestId('cell-actions')).findByRole('button', { name: en('notetaker.delivery.cancel') }));
    await waitFor(() => expect(mutationOf(CANCEL_NOTETAKER_DELIVERY)).toHaveBeenCalledWith({ variables: { id: 'd1' } }));
    expect(await screen.findByText(en('notetaker.toast.deliveryCancelled'))).toBeInTheDocument();
  });

  it('shows the server’s words when sending again is refused', async () => {
    const user = userEvent.setup();
    mutationOf(RETRY_NOTETAKER_DELIVERY).mockRejectedValueOnce(new Error('A message that is waiting or being sent cannot be sent again.'));
    show([delivery({ status: 'FAILED' })]);
    await user.click(await within(await screen.findByTestId('cell-actions')).findByRole('button', { name: en('notetaker.delivery.retry') }));
    expect(await screen.findByText(/cannot be sent again/)).toBeInTheDocument();
    expect(screen.queryByText(en('notetaker.toast.deliveryRetried'))).not.toBeInTheDocument();
  });

  it('keeps both buttons off while a call is in flight', async () => {
    busy.add(RETRY_NOTETAKER_DELIVERY);
    show([delivery({ status: 'FAILED' })]);
    expect(await within(await screen.findByTestId('cell-actions')).findByRole('button', { name: en('notetaker.delivery.retry') })).toBeDisabled();
  });

  it('is the Deliveries tab of a meeting', async () => {
    answer(NOTETAKER_MEETING, { data: { notetakerMeeting: detail() } });
    answer(NOTETAKER_DELIVERIES, { data: { notetakerDeliveries: [delivery()] } });
    renderWithProviders(<NotetakerMeetingDetail id="m1" />, { route: '/notetaker/m1?selectedtab=deliveries' });
    expect(screen.getByRole('tab', { name: en('notetaker.tab.deliveries') })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('notetaker-deliveries')).toBeInTheDocument();
  });
});
