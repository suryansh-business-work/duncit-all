import type { ComponentProps, MutableRefObject } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';
import { columnValue } from '../mocks/table-stub';
import { callLog } from '../mocks/call-log.mock';
import type { CallLogRow } from '../../src/pages/calls/queries';

const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  variables: [] as Array<Record<string, unknown>>,
  refresh: vi.fn(),
  updateRow: vi.fn(),
}));
vi.mock('@apollo/client/react', async (io) => {
  // One client for every render, as Apollo's provider gives.
  const client = {
    query: async ({ variables }: { variables: Record<string, unknown> }) => {
      m.variables.push(variables);
      return { data: { crmCallLogsTable: { rows: m.rows, total: m.rows.length } } };
    },
  };
  return {
    ...(await io<typeof import('@apollo/client/react')>()),
    useApolloClient: () => client,
    useQuery: () => ({ data: { crmCallEvents: [] } }),
    useMutation: () => [m.refresh, { loading: false }],
  };
});
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify: vi.fn() }));
vi.mock('@duncit/table', async (io) => {
  const { StubTable } = await import('../mocks/table-stub');
  // The stub grid cannot repaint one row; this hands the page a spy for it.
  const Table = (p: ComponentProps<typeof StubTable> & { updateRowRef?: MutableRefObject<((row: unknown) => void) | null> }) => {
    if (p.updateRowRef) p.updateRowRef.current = m.updateRow;
    return <StubTable {...p} />;
  };
  return { ...(await io<typeof import('@duncit/table')>()), DuncitTable: Table };
});

import CallLogsPage from '../../src/pages/calls/logs';

const twilioCall = (): CallLogRow =>
  callLog({ id: 'log-2', contact_name: null, contact_value: '+919000000002', call_provider: 'TWILIO', mode: 'PORTAL', ai_engine: null, status: 'NO_ANSWER', cost_amount: 0.75, cost_currency: 'USD', created_by: null, entity_type: 'HOST_LEAD' });

beforeEach(() => {
  m.rows = [callLog(), twilioCall()];
  m.variables = [];
  m.refresh.mockReset();
  m.updateRow.mockReset();
});

describe('All Calls', () => {
  it('asks for every carrier first, then for the carrier whose tab is picked', async () => {
    renderWithProviders(<CallLogsPage />);
    await screen.findByTestId('row-log-1');
    expect(m.variables[0]).toMatchObject({ provider: null, query: expect.objectContaining({ page: 1 }) });
    fireEvent.click(screen.getByRole('tab', { name: 'Vobiz' }));
    await waitFor(() => expect(m.variables.at(-1)).toMatchObject({ provider: 'VOBIZ' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Twilio' }));
    await waitFor(() => expect(m.variables.at(-1)).toMatchObject({ provider: 'TWILIO' }));
  });

  it('opens on the carrier the link names', async () => {
    renderWithProviders(<CallLogsPage />, { initialEntries: ['/calls/logs?carrier=TWILIO'] });
    await screen.findByTestId('row-log-1');
    expect(m.variables[0]).toMatchObject({ provider: 'TWILIO' });
    expect(screen.getByRole('tab', { name: 'Twilio' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows each call with its contact, carrier, mode, status and cost', async () => {
    renderWithProviders(<CallLogsPage />);
    const vobiz = await screen.findByTestId('row-log-1');
    expect(within(vobiz).getByText('Asha Cafe')).toBeInTheDocument();
    expect(within(vobiz).getByText('+919000000001')).toBeInTheDocument();
    expect(within(vobiz).getByText('Vobiz')).toBeInTheDocument();
    expect(within(vobiz).getByText('Call over')).toBeInTheDocument();
    const twilio = screen.getByTestId('row-log-2');
    // No name: the number is the contact, shown once.
    expect(within(twilio).getAllByText('+919000000002')).toHaveLength(1);
    expect(within(twilio).getByText('No answer')).toBeInTheDocument();
  });

  it('sorts, filters and exports by readable values', async () => {
    renderWithProviders(<CallLogsPage />);
    await screen.findByTestId('row-log-1');
    const row = callLog();
    expect(columnValue('contact_name', row)).toBe('Asha Cafe');
    expect(columnValue('contact_name', twilioCall())).toBe('+919000000002');
    expect(columnValue('call_provider', row)).toBe('Vobiz');
    expect(columnValue('mode', row)).toBe('AI · Real-time');
    expect(columnValue('status', row)).toBe('Call over');
    expect(columnValue('duration_seconds', row)).toBe('1:35');
    expect(columnValue('cost_amount', row)).toBe('—');
    expect(columnValue('cost_amount', twilioCall())).toMatch(/\$0\.75$/);
    expect(columnValue('created_by', row)).toBe('user-7');
    expect(columnValue('created_by', twilioCall())).toBe('—');
    expect(columnValue('entity_type', row)).toBe('Venue leads');
    expect(columnValue('direction', row)).toBe('Outgoing');
    expect(columnValue('direction', callLog({ direction: 'INBOUND' }))).toBe('Incoming');
    expect(columnValue('call_purpose', row)).toBe('—');
    expect(columnValue('call_purpose', callLog({ call_purpose: 'ai_calls' }))).toBe('AI agent');
  });

  it('opens a call in the drawer and closes it again', async () => {
    renderWithProviders(<CallLogsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'open-log-1' }));
    expect(screen.getByRole('dialog', { name: 'Call with Asha Cafe' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close call details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('puts a refreshed cost in the drawer and in its row', async () => {
    const updated = callLog({ cost_amount: 2.25, cost_currency: 'INR' });
    m.refresh.mockResolvedValue({ data: { refreshCrmCallCost: updated } });
    renderWithProviders(<CallLogsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'open-log-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cost' }));
    await waitFor(() => expect(m.updateRow).toHaveBeenCalledWith(updated));
    const cost = screen.getByText('Cost', { selector: 'dt' }).nextElementSibling;
    expect(cost).toHaveTextContent('₹2.25');
  });
});
