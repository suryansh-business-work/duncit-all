/**
 * Tech › OpenWA › Audit log. What has to hold: every picked filter reaches the server and "any" is left
 * out, a bad range is refused before anything is asked, and each call says who, how, what and how it ended.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { account, auditRow } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const made = await (await import('../mocks/ops')).apolloOpsFactory(io as never);
  return { ...made, useApolloClient: () => ({ query: h.query }) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));
vi.mock('@mui/x-date-pickers/DateTimePicker', async () => (await import('../mocks/openwa-picker')).openWaPickerFactory());

import AuditPage from '../../src/pages/openwa/audit';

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

describe('audit log', () => {
  const page = (items = [auditRow(), auditRow({ id: 'a2', via: 'MCP', tool: null, access: 'READ', account_id: null, chat_id: null, outcome: 'OK', code: null, http_status: null, verification: 'VERIFIED', duration_ms: 340, user_name: 'ops@duncit.com' })]) =>
    h.query.mockResolvedValue({ data: { openwaAuditLog: { items, total: items.length } } });

  it('lists every call with who, how, what and how it ended', async () => {
    page();
    renderWithProviders(<AuditPage />);
    expect(screen.getByRole('heading', { name: 'Audit log' })).toBeInTheDocument();
    await waitFor(() => expect(rowsOf('Audit log')).toHaveLength(2));
    const [first, second] = rowsOf('Audit log');
    expect(value(first, 'user_name')).toBe('tech@duncit.com');
    expect(value(first, 'via')).toBe('Portal');
    expect(value(first, 'tool')).toBe('openwa_send_text');
    expect(value(first, 'access')).toBe('Write');
    expect(value(first, 'outcome')).toBe('Refused');
    expect(first.querySelector('[data-col="outcome"]')).toHaveTextContent('Refused');
    expect(value(first, 'code')).toBe('RATE_LIMITED · 429');
    expect(value(first, 'verification')).toBe('Could not be read');
    expect(value(first, 'reason')).toBe('Follow-up');
    expect(value(first, 'input_summary')).toBe('chatId=…');
    expect(value(first, 'duration_ms')).toBe('12 ms');
    expect(value(first, 'at')).not.toBe('');
    expect(value(second, 'via')).toBe('AI client (MCP)');
    expect(value(second, 'tool')).toBe('');
    expect(value(second, 'account_id')).toBe('');
    expect(value(second, 'chat_id')).toBe('');
    expect(value(second, 'code')).toBe('');
    expect(value(second, 'outcome')).toBe('OK');
  });

  it('sends every picked filter and leaves "any" out', async () => {
    page();
    renderWithProviders(<AuditPage />);
    await waitFor(() => expect(h.query).toHaveBeenCalled());
    expect(lastVars().filter).toEqual({ op: undefined, account_id: undefined, chat_id: undefined, user_id: undefined, outcome: undefined, access: undefined, via: undefined, since: undefined, until: undefined });
    fireEvent.change(screen.getByRole('textbox', { name: 'Operation' }), { target: { value: 'MessageController_sendText' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Chat' }), { target: { value: '919811111111@c.us' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Person (user id)' }), { target: { value: 'u1' } });
    await pick('Account', 'Sales 919800000001 (CONNECTED)');
    await pick('Outcome', 'Refused');
    await pick('Access', 'Destructive');
    await pick('Via', 'System');
    fireEvent.click(screen.getByRole('button', { name: 'set Since' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() =>
      expect(lastVars().filter).toEqual({ op: 'MessageController_sendText', account_id: 'acc-1', chat_id: '919811111111@c.us', user_id: 'u1', outcome: 'REFUSED', access: 'DESTRUCTIVE', via: 'SYSTEM', since: '2027-01-02T03:04:00.000Z', until: undefined })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(lastVars().filter.outcome).toBeUndefined());
    expect(screen.getByRole('combobox', { name: 'Via' })).toHaveTextContent('Any');
  });

  it('refuses an Until before Since, narrows the page by person, and refreshes', async () => {
    page();
    renderWithProviders(<AuditPage />);
    await waitFor(() => expect(rowsOf('Audit log')).toHaveLength(2));
    const calls = h.query.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'set Since' }));
    fireEvent.click(screen.getByRole('button', { name: 'early Until' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Until has to be after Since')).toBeInTheDocument();
    expect(h.query.mock.calls.length).toBe(calls);
    fireEvent.change(screen.getByLabelText('Search this page'), { target: { value: 'ops@' } });
    await waitFor(() => expect(rowsOf('Audit log')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(h.query.mock.calls.length).toBeGreaterThan(calls + 1));
  });

  it('still filters when the accounts could not be listed', async () => {
    ops.q.OpenWaAccounts = { error: new Error('down') };
    page();
    renderWithProviders(<AuditPage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Every account']);
  });

  it('says when no call matches', async () => {
    page([]);
    renderWithProviders(<AuditPage />);
    expect(await screen.findByText('No call matches')).toBeInTheDocument();
  });
});
