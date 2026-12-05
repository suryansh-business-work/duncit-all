import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { deliveryRow, deliveryStats } from '../mocks/delivery.mock';
import { columnValue } from '../mocks/table-stub';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  stats: undefined as unknown,
  statsLoading: false,
  statsError: undefined as unknown,
  statsVars: [] as unknown[],
  drawer: [] as { row: unknown; onClose: () => void; onChanged: () => void }[],
}));

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
  useApolloTableFetch: () => () => Promise.resolve({ rows: m.rows, total: m.rows.length }),
}));
vi.mock('../../src/pages/whatsapp-page/useWaCurrency', () => ({ useWaCurrency: () => '₹' }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { data: { labels: string[]; datasets: { label: string; data: number[] }[] } }) => (
    <div data-testid="bar">{JSON.stringify({ labels: props.data.labels, sets: props.data.datasets.map((set) => [set.label, set.data]) })}</div>
  ),
}));
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (_doc: unknown, options: { variables: unknown }) => {
    m.statsVars.push(options.variables);
    return { data: m.stats ? { whatsappDeliveryStats: m.stats } : undefined, loading: m.statsLoading, error: m.statsError };
  },
}));
vi.mock('../../src/pages/whatsapp-page/wa-delivery/DeliveryDrawer', () => ({
  default: (p: { row: unknown; onClose: () => void; onChanged: () => void }) => {
    m.drawer.push(p);
    return p.row ? <div>drawer-open</div> : null;
  },
}));

import WaDelivery from '../../src/pages/whatsapp-page/wa-delivery';
import DeliveryLog, { AUTO_REFRESH_MS } from '../../src/pages/whatsapp-page/wa-delivery/DeliveryLog';
import { sumByDay } from '../../src/pages/whatsapp-page/wa-delivery/DeliveryDailyChart';
import { deliveryColumns } from '../../src/pages/whatsapp-page/wa-delivery/deliveryColumns';
import { STATE_KEYS, errorText, labelOf, optionsOf, percent } from '../../src/pages/whatsapp-page/wa-delivery/deliveryHelpers';

const t = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() }).t;

beforeEach(() => {
  m.rows = [];
  m.stats = undefined;
  m.statsLoading = false;
  m.statsError = undefined;
  m.statsVars = [];
  m.drawer = [];
});
afterEach(() => vi.useRealTimers());

describe('delivery helpers', () => {
  it('labels a known code from the bundle and shows an unknown one as itself', () => {
    expect(labelOf(t, STATE_KEYS, 'DELIVERED')).toBe('Delivered');
    expect(labelOf(t, STATE_KEYS, 'TELEPORTED')).toBe('TELEPORTED');
  });

  it('offers every known code as a labelled option', () => {
    const options = optionsOf(t, STATE_KEYS);
    expect(options).toHaveLength(12);
    expect(options[0]).toEqual({ value: 'CREATED', label: 'Created' });
  });

  it('prints a rate to one decimal and an error as its message', () => {
    expect(percent(t, 62.456)).toBe('62.5%');
    expect(errorText(new Error('boom'))).toBe('boom');
    expect(errorText('plain')).toBe('plain');
  });
});

describe('delivery columns', () => {
  const columns = deliveryColumns(t, '₹');
  const value = (field: string, row = deliveryRow()) => columns.find((column) => column.field === field)?.valueGetter?.(row);

  it('exports the delivery state, recipient, failure and provider by their readable values', () => {
    expect(value('delivery_status')).toBe('Submitted');
    expect(value('phone')).toBe('Asha 918791234693');
    expect(value('phone', deliveryRow({ recipient_name: '', phone: '' }))).toBe('—');
    expect(value('failure_reason')).toBe('—');
    expect(value('failure_reason', deliveryRow({ failure_code: '131026', failure_reason: 'Undeliverable' }))).toBe('131026 · Undeliverable');
    expect(value('provider')).toBe('AiSensy');
    expect(value('provider', deliveryRow({ provider: 'OTHER' }))).toBe('OTHER');
    expect(value('cost')).toBe('₹0.86');
  });

  it('shows a dash for every empty text value', () => {
    const empty = deliveryRow({ campaign: '', template: '', message_status: '', source: '', message_id: '' });
    for (const field of ['campaign', 'template', 'message_status', 'source', 'message_id']) expect(value(field, empty)).toBe('—');
    expect(value('category')).toBe('Marketing');
  });
});

describe('DeliveryLog', () => {
  it('draws every row with its state, recipient and failure, and opens one in the drawer', async () => {
    m.rows = [deliveryRow(), deliveryRow({ id: 'm2', delivery_status: 'FAILED', failure_code: '131026', failure_reason: 'Not on WhatsApp' })];
    renderWithProviders(<DeliveryLog />);

    const failed = await screen.findByTestId('row-MESSAGE-m2');
    expect(within(failed).getByText('Failed')).toBeInTheDocument();
    expect(within(failed).getByText('131026 · Not on WhatsApp')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-MESSAGE-m1')).getByText('Asha')).toBeInTheDocument();
    expect(columnValue('delivery_status', m.rows[0])).toBe('Submitted');

    fireEvent.click(screen.getByText('open-MESSAGE-m2'));
    expect(screen.getByText('drawer-open')).toBeInTheDocument();
    act(() => m.drawer.at(-1)?.onClose());
    expect(screen.queryByText('drawer-open')).not.toBeInTheDocument();
  });

  it('does not reload on a timer when auto-refresh is off or switched back off', async () => {
    m.rows = [deliveryRow()];
    renderWithProviders(<DeliveryLog />);
    await screen.findByTestId('row-MESSAGE-m1');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const toggle = screen.getByRole('switch', { name: 'Auto-refresh' });
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    m.rows = [deliveryRow({ delivery_status: 'READ' })];
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS * 3));
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('Read')).not.toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
  });

  it('shows dashes for a recipient with no name or number', async () => {
    m.rows = [deliveryRow({ recipient_name: '', phone: '' })];
    renderWithProviders(<DeliveryLog />);
    const row = await screen.findByTestId('row-MESSAGE-m1');
    expect(within(row.querySelector('[data-field="phone"]') as HTMLElement).getAllByText('—')).toHaveLength(2);
  });

  it('runs the reload the drawer asks for after a change', async () => {
    m.rows = [deliveryRow()];
    renderWithProviders(<DeliveryLog />);
    await screen.findByTestId('row-MESSAGE-m1');
    m.rows = [deliveryRow({ delivery_status: 'DELIVERED' })];
    act(() => m.drawer.at(-1)?.onChanged());
    expect(await screen.findByText('Delivered')).toBeInTheDocument();
  });

  it('keeps reloading on a timer while auto-refresh is on', async () => {
    m.rows = [deliveryRow()];
    renderWithProviders(<DeliveryLog />);
    await screen.findByTestId('row-MESSAGE-m1');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }));
    m.rows = [deliveryRow({ delivery_status: 'READ' })];
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS));
    vi.useRealTimers();
    expect(await screen.findByText('Read')).toBeInTheDocument();
  });
});

describe('DeliveryStats and the Delivery tab', () => {
  it('shows the funnel, rates, both costs, the daily chart and the breakdown', () => {
    m.stats = deliveryStats();
    renderWithProviders(<WaDelivery />);

    expect(screen.getByText(/Sent only means the provider accepted it/)).toBeInTheDocument();
    expect(screen.getByText('Attempts').closest('div')?.parentElement).toHaveTextContent('10');
    expect(screen.getByText('62.5%')).toBeInTheDocument();
    expect(screen.getByText('₹6.88')).toBeInTheDocument();
    expect(screen.getByText('₹5.50')).toBeInTheDocument();
    expect(screen.getByText('Message undeliverable')).toBeInTheDocument();
    expect(screen.getByText('No reason given')).toBeInTheDocument();
    expect(screen.getByText('131026 · 2 times')).toBeInTheDocument();
    expect(screen.getByText('otp_login')).toBeInTheDocument();
    const chart = JSON.parse(screen.getByTestId('bar').textContent ?? '{}') as { sets: [string, number[]][] };
    expect(chart.sets[0]).toEqual(['Accepted', [3, 5]]);
  });

  it('says AiSensy reported no bill, and that nothing failed, when that is so', () => {
    m.stats = deliveryStats({ actual_cost: null, failure_reasons: [] });
    renderWithProviders(<WaDelivery />);
    expect(screen.getByText('Not reported')).toBeInTheDocument();
    expect(screen.getByText('Nothing failed in this window.')).toBeInTheDocument();
  });

  it('asks for the chosen window and provider', () => {
    m.stats = deliveryStats();
    renderWithProviders(<WaDelivery />);
    expect(m.statsVars.at(-1)).toMatchObject({ provider: null, to: null });

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Provider' }));
    fireEvent.click(screen.getByRole('option', { name: 'OpenWA' }));
    expect(m.statsVars.at(-1)).toMatchObject({ provider: 'OPENWA' });

    const before = (m.statsVars.at(-1) as { from: string }).from;
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Window' }));
    fireEvent.click(screen.getByRole('option', { name: /30/ }));
    const after = (m.statsVars.at(-1) as { from: string }).from;
    expect(new Date(before).getTime() - new Date(after).getTime()).toBeGreaterThan(20 * 24 * 3600 * 1000);
  });

  it('shows a loader while loading and an error when the dashboard cannot load', () => {
    m.statsLoading = true;
    const { container, unmount } = renderWithProviders(<WaDelivery />);
    expect(container.querySelector('.MuiSkeleton-root')).not.toBeNull();
    unmount();
    m.statsLoading = false;
    m.statsError = new Error('down');
    renderWithProviders(<WaDelivery />);
    expect(screen.getByText('Could not load the delivery dashboard')).toBeInTheDocument();
  });
});

describe('sumByDay', () => {
  it('adds providers together per day, counts never-sent as failed, and orders days', () => {
    const days = sumByDay(deliveryStats().daily);
    expect(days.map(([day]) => day)).toEqual(['2026-11-29', '2026-11-30']);
    expect(days[1][1]).toEqual({ accepted: 5, delivered: 3, read: 2, failed: 2 });
  });
});
