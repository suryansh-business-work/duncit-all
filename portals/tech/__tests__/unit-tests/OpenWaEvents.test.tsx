/**
 * Tech › OpenWA › Events. What has to hold: the filter boxes become exactly the server's filter (an empty
 * box or "any" is left out), a bad range is refused before anything is asked, the table pages through the
 * server and only narrows the page on screen, and an event opens with its data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { account, event } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const made = await (await import('../mocks/ops')).apolloOpsFactory(io as never);
  return { ...made, useApolloClient: () => ({ query: h.query }) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));
vi.mock('@mui/x-date-pickers/DateTimePicker', async () => (await import('../mocks/openwa-picker')).openWaPickerFactory());

import EventsPage from '../../src/pages/openwa/events';
import DateTimeField from '../../src/pages/openwa/components/DateTimeField';

const lastVars = () => h.query.mock.calls.at(-1)?.[0].variables;
const rowsOf = (name: string) => within(screen.getByRole('table', { name })).queryAllByRole('row');
const value = (row: HTMLElement, col: string) => row.querySelector(`[data-col="${col}"]`)?.getAttribute('data-value');

async function pick(label: string, option: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
}

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  ops.q.OpenWaAccounts = { data: { openwaAccounts: [account()] } };
});

describe('events', () => {
  const page = (items = [event(), event({ id: 'ev2', event: 'session.status', account_id: null, chat_id: null, message_id: null, deliveries: 3, data_json: null })], total = 120) =>
    h.query.mockResolvedValue({ data: { openwaEvents: { items, total } } });

  it('lists the first page of every event, newest first, with each column', async () => {
    page();
    renderWithProviders(<EventsPage />);
    expect(screen.getByRole('heading', { name: 'Events' })).toBeInTheDocument();
    await waitFor(() => expect(rowsOf('Events')).toHaveLength(2));
    expect(lastVars()).toEqual({ filter: { event: undefined, account_id: undefined, chat_id: undefined, message_id: undefined, since: undefined, until: undefined }, page: 1, page_size: 50 });
    expect(h.query.mock.calls[0][0].fetchPolicy).toBe('network-only');
    expect(screen.getByRole('table', { name: 'Events' })).toHaveAttribute('data-total', '120');
    const [first, second] = rowsOf('Events');
    expect(value(first, 'event')).toBe('message.reaction');
    expect(value(first, 'account_id')).toBe('acc-1');
    expect(value(first, 'received_at')).not.toBe('');
    expect(value(first, 'occurred_at')).not.toBe('');
    expect(value(second, 'account_id')).toBe('');
    expect(value(second, 'chat_id')).toBe('');
    expect(value(second, 'message_id')).toBe('');
    expect(value(second, 'deliveries')).toBe('3');
  });

  it('turns the filled boxes into the filter, and Clear puts every box back', async () => {
    page();
    renderWithProviders(<EventsPage />);
    await waitFor(() => expect(h.query).toHaveBeenCalled());
    fireEvent.change(screen.getByRole('textbox', { name: 'Event' }), { target: { value: ' message.* ' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Chat' }), { target: { value: '120363@g.us' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Message id' }), { target: { value: 'm1' } });
    await pick('Account', 'Sales 919800000001 (CONNECTED)');
    fireEvent.click(screen.getByRole('button', { name: 'early Since' }));
    fireEvent.click(screen.getByRole('button', { name: 'set Until' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() =>
      expect(lastVars().filter).toEqual({ event: 'message.*', account_id: 'acc-1', chat_id: '120363@g.us', message_id: 'm1', since: '2027-01-01T00:00:00.000Z', until: '2027-01-02T03:04:00.000Z' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(lastVars().filter.event).toBeUndefined());
    expect(screen.getByRole('textbox', { name: 'Event' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent('Every account');
  });

  it('refuses an Until before Since, a half-typed date and a box that is too long, and asks nothing', async () => {
    page();
    renderWithProviders(<EventsPage />);
    await waitFor(() => expect(h.query).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'set Since' }));
    fireEvent.click(screen.getByRole('button', { name: 'early Until' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Until has to be after Since')).toBeInTheDocument();
    expect(screen.getByTestId('picker Until')).toHaveAttribute('data-error', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'clear Until' }));
    fireEvent.click(screen.getByRole('button', { name: 'break Since' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message id' }), { target: { value: 'x'.repeat(201) } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Enter a complete date and time')).toBeInTheDocument();
    expect(screen.getByText('Use at most 200 characters')).toBeInTheDocument();
    expect(h.query).toHaveBeenCalledTimes(1);
  });

  it('pages through the server, narrows only the page on screen, and refreshes on demand', async () => {
    page();
    renderWithProviders(<EventsPage />);
    const table = screen.getByRole('table', { name: 'Events' });
    await waitFor(() => expect(rowsOf('Events')).toHaveLength(2));
    fireEvent.click(within(table).getByRole('button', { name: 'next page' }));
    await waitFor(() => expect(lastVars().page).toBe(2));
    fireEvent.change(within(table).getByLabelText('Search this page'), { target: { value: 'SESSION' } });
    await waitFor(() => expect(rowsOf('Events')).toHaveLength(1));
    expect(rowsOf('Events')[0]).toHaveAttribute('data-id', 'ev2');
    expect(lastVars().filter).not.toHaveProperty('search');
    const before = h.query.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(h.query.mock.calls.length).toBe(before + 1));
  });

  it('opens an event with when it happened, its key and its data, and closes it', async () => {
    page();
    renderWithProviders(<EventsPage />);
    await waitFor(() => expect(rowsOf('Events')).toHaveLength(2));
    fireEvent.click(rowsOf('Events')[0]);
    const drawer = await screen.findByRole('presentation');
    expect(within(drawer).getByRole('heading', { name: 'message.reaction' })).toBeInTheDocument();
    expect(within(drawer).getByText(/^Happened at .+, delivered 1 times\.$/)).toBeInTheDocument();
    expect(within(drawer).getByText('Idempotency key k-1')).toBeInTheDocument();
    expect(within(drawer).getByLabelText('Event data')).toHaveTextContent('"emoji": "+1"');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'message.reaction' })).not.toBeInTheDocument());
  });

  it('says when nothing matches, when the server answered nothing, and when it failed', async () => {
    h.query.mockResolvedValueOnce({ data: undefined });
    const { unmount } = renderWithProviders(<EventsPage />);
    expect(await screen.findByText('No event matches')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Events' })).toHaveAttribute('data-total', '0');
    unmount();
    h.query.mockRejectedValueOnce(new Error('Only Tech can manage the WhatsApp gateway.'));
    renderWithProviders(<EventsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only Tech can manage the WhatsApp gateway.');
  });

  it('still filters when the accounts could not be listed', async () => {
    ops.q.OpenWaAccounts = { error: new Error('down') };
    page();
    renderWithProviders(<EventsPage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(1);
  });
});

describe('the date box', () => {
  function Harness() {
    const { control } = useForm<{ when?: Date | null }>();
    return <DateTimeField control={control} name="when" label="When" />;
  }

  it('shows no moment for a field the form never set, then the one picked', () => {
    renderWithProviders(<Harness />);
    const box = screen.getByTestId('picker When');
    expect(box).toHaveTextContent('empty');
    expect(box).toHaveAttribute('data-error', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'set When' }));
    expect(box).toHaveTextContent('2027-01-02T03:04:00.000Z');
  });
});
