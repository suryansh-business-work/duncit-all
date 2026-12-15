import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { format, subDays } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';
import { columnValue, searchRows } from '../mocks/table-stub';
import { callLog } from '../mocks/call-log.mock';
import { windowEndingToday } from '../../src/pages/msg91-otp/date-window';

const m = vi.hoisted(() => ({
  records: undefined as unknown,
  recordVars: [] as Array<Record<string, unknown>>,
  lookupRows: [] as unknown[],
  lookupError: null as Error | null,
  lookupVars: [] as unknown[],
  notify: vi.fn(),
}));
const opName = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0].name?.value ?? '';
vi.mock('@apollo/client/react', async (io) => {
  // One client for every render, as Apollo's provider gives: a new one per
  // render would refetch the grid on its own and hide what Load does.
  const client = {
    query: async ({ query, variables }: { query: Parameters<typeof opName>[0]; variables: Record<string, unknown> }) => {
      if (opName(query) === 'VobizCallRecords') {
        m.recordVars.push(variables);
        return { data: m.records === undefined ? undefined : { vobizCallRecords: m.records } };
      }
      m.lookupVars.push(variables);
      if (m.lookupError) throw m.lookupError;
      return { data: { crmCallLogsTable: { rows: m.lookupRows, total: m.lookupRows.length } } };
    },
  };
  return {
    ...(await io<typeof import('@apollo/client/react')>()),
    useApolloClient: () => client,
    // The credit card and the drawer's timeline: their own suites cover them.
    useQuery: () => ({ data: undefined }),
    useMutation: () => [vi.fn(), { loading: false }],
  };
});
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
}));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify: m.notify }));

import VobizAccountPage from '../../src/pages/calls/vobiz';

const record = (over: Record<string, unknown> = {}) => ({
  uuid: 'cdr-1',
  from: '+918000000000',
  to: '+919000000001',
  direction: 'outbound',
  duration: 95,
  billsec: 60,
  total_cost: 0.6,
  streaming_cost: 0.1,
  currency: 'INR',
  hangup_cause: 'NORMAL_CLEARING',
  hangup_source: 'callee',
  answered_at: null,
  started_at: '2026-12-01T10:00:00.000Z',
  ended_at: null,
  log_id: 'log-1',
  ...over,
});
const page = (over: Record<string, unknown> = {}) => ({
  rows: [record(), record({ uuid: 'cdr-2', to: '+919111111111', log_id: null, hangup_cause: '', direction: '' })],
  total: 40,
  error: '',
  summary: { total_calls: 3, answered_calls: 2, total_cost: 1.8, billable_seconds: 125, duration_seconds: 200 },
  ...over,
});
const metric = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
const dayInputs = () =>
  Array.from(screen.getByTestId('msg91-date-window').querySelectorAll<HTMLInputElement>('input'));
const load = () => fireEvent.click(screen.getByRole('button', { name: /load/i }));

beforeEach(() => {
  m.records = page();
  m.recordVars = [];
  m.lookupRows = [callLog()];
  m.lookupError = null;
  m.lookupVars = [];
  m.notify.mockReset();
});

describe('Vobiz call records', () => {
  it('asks Vobiz for the grid page and size over the last week', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    const week = windowEndingToday(7);
    expect(m.recordVars[0]).toEqual({ page: 1, per_page: 100, start_date: week.start, end_date: week.end });
  });

  it('sums the window up from Vobiz', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    expect(metric('Calls')).toHaveTextContent('3');
    expect(metric('Answered')).toHaveTextContent('2 (67%)');
    expect(metric('Total cost')).toHaveTextContent('₹1.80');
    expect(metric('Billable time')).toHaveTextContent('2:05');
  });

  it('shows why Vobiz could not answer instead of totals', async () => {
    m.records = page({ rows: [], total: 0, error: 'Vobiz is not configured' });
    renderWithProviders(<VobizAccountPage />);
    expect(await screen.findByText('Vobiz could not be read: Vobiz is not configured')).toBeInTheDocument();
    expect(screen.queryByText('Billable time', { selector: 'dt' })).not.toBeInTheDocument();
  });

  it('shows an empty table and no totals when Vobiz sent nothing back', async () => {
    m.records = undefined;
    renderWithProviders(<VobizAccountPage />);
    expect(await screen.findByText('Vobiz has no call records for these days.')).toBeInTheDocument();
    expect(screen.queryByText('Billable time', { selector: 'dt' })).not.toBeInTheDocument();
  });

  it('narrows the page Vobiz returned by number, call ID or hangup cause', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    expect(await searchRows('9111')).toEqual({ rows: [expect.objectContaining({ uuid: 'cdr-2' })], total: 1 });
    expect(await searchRows('  CDR-1 ')).toEqual({ rows: [expect.objectContaining({ uuid: 'cdr-1' })], total: 1 });
    expect((await searchRows(''))?.total).toBe(40);
  });

  it('shows durations, cost and dashes for what Vobiz left blank', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    const blank = record({ log_id: null, hangup_cause: '', direction: '', total_cost: null });
    expect(columnValue('from', record())).toBe('+918000000000');
    expect(columnValue('to', record())).toBe('+919000000001');
    expect(columnValue('direction', record())).toBe('outbound');
    expect(columnValue('direction', blank)).toBe('—');
    expect(columnValue('duration', record())).toBe('1:35');
    expect(columnValue('billsec', record())).toBe('1:00');
    expect(columnValue('total_cost', record())).toBe('₹0.60');
    expect(columnValue('total_cost', blank)).toBe('—');
    expect(columnValue('hangup_cause', blank)).toBe('—');
    expect(within(screen.getByTestId('row-cdr-2')).queryByRole('button', { name: /Open the CRM call/ })).not.toBeInTheDocument();
  });

  it('re-reads Vobiz for the same days and asks again for new ones', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    load();
    await waitFor(() => expect(m.recordVars).toHaveLength(2));
    expect(m.recordVars[1]).toEqual(m.recordVars[0]);
    const start = subDays(new Date(), 20);
    fireEvent.change(dayInputs()[0], { target: { value: format(start, 'MM/dd/yyyy') } });
    load();
    await waitFor(() => expect(m.recordVars.at(-1)).toMatchObject({ start_date: format(start, 'yyyy-MM-dd') }));
  });

  it('refuses a window wider than 90 days in its own words', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    fireEvent.change(dayInputs()[0], { target: { value: format(subDays(new Date(), 120), 'MM/dd/yyyy') } });
    load();
    expect(await screen.findByText('Pick at most 90 days at a time')).toBeInTheDocument();
    expect(m.recordVars).toHaveLength(1);
  });
});

describe('Opening the CRM call of a record', () => {
  it('finds the call by its Vobiz id and opens it in the drawer', async () => {
    renderWithProviders(<VobizAccountPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open the CRM call cdr-1' }));
    expect(await screen.findByRole('dialog', { name: 'Call with Asha Cafe' })).toBeInTheDocument();
    expect(m.lookupVars[0]).toEqual({ provider: 'VOBIZ', query: { search: 'cdr-1', page: 1, page_size: 10 } });
    fireEvent.click(screen.getByRole('button', { name: 'Close call details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says so when the call is no longer in the CRM log', async () => {
    m.lookupRows = [callLog({ id: 'someone-else' })];
    renderWithProviders(<VobizAccountPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open the CRM call cdr-1' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('This call is not in the CRM call log any more.', 'warning'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the error when the call cannot be read', async () => {
    m.lookupError = new Error('Not authorised');
    renderWithProviders(<VobizAccountPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open the CRM call cdr-1' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Not authorised', 'error'));
  });
});

describe('Narrowing Vobiz records to a number', () => {
  const numberInput = (label: string) => within(screen.getByTestId('vobiz-number-filter')).getByLabelText(label);
  const apply = () => fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  it('asks Vobiz for one caller and one callee number, and for any number again once cleared', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    fireEvent.change(numberInput('From number'), { target: { value: ' +918000000000 ' } });
    fireEvent.change(numberInput('To number'), { target: { value: '+919111111111' } });
    apply();
    await waitFor(() => expect(m.recordVars.at(-1)).toMatchObject({ from_number: '+918000000000', to_number: '+919111111111' }));
    const asked = m.recordVars.length;
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(m.recordVars.length).toBeGreaterThan(asked));
    expect(m.recordVars.at(-1)).toEqual({ page: 1, per_page: 100, start_date: expect.any(String), end_date: expect.any(String) });
    expect(numberInput('From number')).toHaveValue('');
  });

  it('asks for the callee alone when only that number is given', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    fireEvent.change(numberInput('To number'), { target: { value: '+919111111111' } });
    apply();
    await waitFor(() => expect(m.recordVars.at(-1)).toMatchObject({ to_number: '+919111111111' }));
    expect(m.recordVars.at(-1)?.from_number).toBeUndefined();
  });

  it('refuses a number without its country code and does not ask Vobiz', async () => {
    renderWithProviders(<VobizAccountPage />);
    await screen.findByTestId('row-cdr-1');
    fireEvent.change(numberInput('From number'), { target: { value: '98000 00000' } });
    apply();
    expect(await screen.findByText('Enter the full number with its country code, like +919800000000.')).toBeInTheDocument();
    expect(numberInput('From number')).toHaveAttribute('aria-invalid', 'true');
    expect(m.recordVars).toHaveLength(1);
  });
});

describe('Opening a record row', () => {
  it('opens the CRM call of a record that is one of ours, and nothing for any other row', async () => {
    renderWithProviders(<VobizAccountPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'open-cdr-2' }));
    expect(m.lookupVars).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'open-cdr-1' }));
    expect(await screen.findByRole('dialog', { name: 'Call with Asha Cafe' })).toBeInTheDocument();
    expect(m.lookupVars).toEqual([{ provider: 'VOBIZ', query: { search: 'cdr-1', page: 1, page_size: 10 } }]);
  });
});
