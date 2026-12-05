import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { webhookRow } from '../mocks/delivery.mock';
import { columnValue, searchRows } from '../mocks/table-stub';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  clientQuery: vi.fn(),
  health: undefined as unknown,
  healthLoading: false,
  healthError: undefined as unknown,
  refetch: vi.fn(() => Promise.resolve()),
  replay: vi.fn(),
  reconcile: vi.fn(),
  lazy: vi.fn(() => Promise.resolve()),
  lazyState: { data: undefined as unknown, loading: false, error: undefined as unknown },
  confirm: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
}));
vi.mock('../../src/pages/whatsapp-page/useWaCurrency', () => ({ useWaCurrency: () => '₹' }));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  useConfirm: () => m.confirm,
  notify: (...args: unknown[]) => m.notify(...args),
}));
vi.mock('@apollo/client/react', async (io) => {
  const real = await io<typeof import('@apollo/client/react')>();
  const queries = await import('../../src/pages/whatsapp-page/wa-delivery/queries');
  return {
    ...real,
    useApolloClient: () => ({ query: m.clientQuery }),
    useQuery: () => ({ data: m.health, loading: m.healthLoading, error: m.healthError, refetch: m.refetch }),
    useMutation: (doc: unknown) => (doc === queries.REPLAY_AISENSY_WEBHOOK ? [m.replay, { loading: false }] : [m.reconcile, { loading: false }]),
    useLazyQuery: () => [m.lazy, m.lazyState],
  };
});

import { DeliveryDiagnostics, WebhookLogs } from '../../src/pages/whatsapp-page/wa-delivery';
import { canReplay } from '../../src/pages/whatsapp-page/wa-delivery/WebhookDetail';
import { webhookColumns, webhookVariables } from '../../src/pages/whatsapp-page/wa-delivery/webhookColumns';
import TestPreflight from '../../src/pages/whatsapp-page/wa-test-form/TestPreflight';

const t = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() }).t;
const query = (over: object = {}) => ({ search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'desc' as const, filters: [], ...over });

beforeEach(() => {
  for (const fn of [m.clientQuery, m.replay, m.reconcile, m.lazy, m.confirm, m.notify, m.refetch]) fn.mockReset();
  m.refetch.mockResolvedValue(undefined);
  m.lazy.mockResolvedValue(undefined);
  m.health = undefined;
  m.healthLoading = false;
  m.healthError = undefined;
  m.lazyState = { data: undefined, loading: false, error: undefined };
});

describe('webhookVariables', () => {
  it('sends the search, page and every supported filter', () => {
    const variables = webhookVariables(
      query({
        search: '  d3bca25a ',
        page: 2,
        pageSize: 50,
        filters: [
          { field: 'result', op: 'in', values: ['REJECTED'] },
          { field: 'processing_status', op: 'eq', value: 'FAILED' },
          { field: 'event', op: 'contains', value: 'receipt' },
          { field: 'at', op: 'between', values: ['2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z'] },
          { field: 'matched_id', op: 'eq', value: 'ignored' },
        ],
      })
    );
    expect(variables).toEqual({
      filter: { search: 'd3bca25a', result: 'REJECTED', processing_status: 'FAILED', event: 'receipt', from: '2026-12-01T00:00:00.000Z', to: '2026-12-02T00:00:00.000Z' },
      page: 2,
      page_size: 50,
    });
  });

  it('reads an open-ended date, drops an empty range end, and refuses an unknown result', () => {
    expect(webhookVariables(query({ filters: [{ field: 'at', op: 'gte', value: '2026-12-01' }] })).filter).toEqual({ search: undefined, from: '2026-12-01' });
    expect(webhookVariables(query({ filters: [{ field: 'at', op: 'lte', value: '2026-12-02' }] })).filter).toEqual({ search: undefined, to: '2026-12-02' });
    expect(webhookVariables(query({ filters: [{ field: 'at', op: 'between', values: ['', '2026-12-02'] }] })).filter).toEqual({ search: undefined, from: undefined, to: '2026-12-02' });
    expect(webhookVariables(query({ filters: [{ field: 'at', op: 'between' }] })).filter).toMatchObject({ from: undefined, to: undefined });
    expect(webhookVariables(query({ filters: [{ field: 'at', op: 'eq', value: 'x' }] })).filter).toEqual({ search: undefined });
    expect(webhookVariables(query({ filters: [{ field: 'result', op: 'eq', value: 'MAYBE' }] })).filter.result).toBeUndefined();
  });
});

describe('webhook columns', () => {
  const columns = webhookColumns(t);
  const value = (field: string, row = webhookRow()) => columns.find((column) => column.field === field)?.valueGetter?.(row);

  it('exports readable values and dashes for empty ones', () => {
    expect(value('result')).toBe('Accepted');
    expect(value('processing_status')).toBe('Unmatched');
    expect(value('processing_status', webhookRow({ processing_status: '' }))).toBe('—');
    expect(value('delivery_state')).toBe('Failed');
    expect(value('delivery_state', webhookRow({ delivery_state: '' }))).toBe('—');
    expect(value('matched_id')).toBe('—');
    expect(value('matched_id', webhookRow({ matched_kind: 'MESSAGE', matched_id: 'm1' }))).toBe('MESSAGE m1');
    expect(value('error')).toBe('Recipient not in allowed list');
    expect(value('error', webhookRow({ failure_reason: '' }))).toBe('—');
    expect(value('event', webhookRow({ event: '' }))).toBe('—');
    expect(value('replay_count')).toBe(0);
    expect(columns.every((column) => column.sortable === false)).toBe(true);
  });

  it('only offers a replay for an accepted receipt that failed or matched nothing', () => {
    expect(canReplay(webhookRow())).toBe(true);
    expect(canReplay(webhookRow({ processing_status: 'FAILED' }))).toBe(true);
    expect(canReplay(webhookRow({ processing_status: 'PROCESSED' }))).toBe(false);
    expect(canReplay(webhookRow({ result: 'REJECTED' }))).toBe(false);
  });
});

describe('WebhookLogs', () => {
  it('reads the webhook log page by page and draws each post', async () => {
    m.clientQuery.mockResolvedValue({ data: { aisensyWebhookLogs: { rows: [webhookRow(), webhookRow({ id: 'w2', result: 'REJECTED', processing_status: '', delivery_state: '' })], total: 2, page: 1, page_size: 25 } } });
    renderWithProviders(<WebhookLogs />);
    const row = await screen.findByTestId('row-w1');
    expect(within(row).getByText('Unmatched')).toBeInTheDocument();
    expect(within(screen.getByTestId('row-w2')).getByText('Refused')).toBeInTheDocument();
    expect(m.clientQuery).toHaveBeenCalledWith(expect.objectContaining({ fetchPolicy: 'network-only', variables: { filter: { search: undefined }, page: 1, page_size: 100 } }));
    expect(columnValue('result', webhookRow())).toBe('Accepted');

    m.clientQuery.mockResolvedValueOnce({ data: undefined });
    await expect(searchRows('wamid.HBg')).resolves.toEqual({ rows: [], total: 0 });
  });

  it('opens a post, replays it after a confirm, and reloads the log', async () => {
    m.clientQuery.mockResolvedValue({ data: { aisensyWebhookLogs: { rows: [webhookRow()], total: 1, page: 1, page_size: 25 } } });
    renderWithProviders(<WebhookLogs />);
    fireEvent.click(await screen.findByText('open-w1'));
    const drawer = screen.getByRole('presentation');
    expect(within(drawer).getByText('{"messageId":"d3bca25a"}')).toBeInTheDocument();
    expect(within(drawer).getByText('No message matched')).toBeInTheDocument();

    m.confirm.mockResolvedValueOnce(false);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalled());
    expect(m.replay).not.toHaveBeenCalled();

    m.confirm.mockResolvedValue(true);
    m.replay.mockResolvedValueOnce({ data: { replayAisensyWebhook: webhookRow({ processing_status: 'PROCESSED', matched_kind: 'MESSAGE', matched_id: 'm1', replay_count: 1 }) } });
    const loads = m.clientQuery.mock.calls.length;
    fireEvent.click(within(drawer).getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Webhook post applied again', 'success'));
    expect(m.replay).toHaveBeenCalledWith({ variables: { id: 'w1' } });
    expect(await screen.findByText('MESSAGE m1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replay' })).not.toBeInTheDocument();
    await waitFor(() => expect(m.clientQuery.mock.calls.length).toBeGreaterThan(loads));
  });

  it('reports a failed replay and keeps the post as it was', async () => {
    m.clientQuery.mockResolvedValue({ data: { aisensyWebhookLogs: { rows: [webhookRow()], total: 1, page: 1, page_size: 25 } } });
    renderWithProviders(<WebhookLogs />);
    fireEvent.click(await screen.findByText('open-w1'));
    m.confirm.mockResolvedValue(true);
    m.replay.mockRejectedValueOnce(new Error('NOT_A_RECEIPT'));
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: NOT_A_RECEIPT', 'error'));
    m.replay.mockResolvedValueOnce({ data: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Webhook post applied again', 'success'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('{"messageId":"d3bca25a"}')).not.toBeInTheDocument());
  });
});

const health = (over: object = {}) => ({
  whatsappWebhookHealth: {
    status: 'WARN',
    checked_at: '2026-12-01T10:00:00.000Z',
    last_event_at: '2026-12-01T09:00:00.000Z',
    last_receipt_at: '',
    received_24h: 12,
    processed_24h: 9,
    duplicate_24h: 1,
    unmatched_24h: 2,
    failed_24h: 0,
    rejected_24h: 3,
    pending_reconcile: 4,
    last_reconcile_at: '',
    project_api_configured: true,
    secret_configured: true,
    checks: [
      { key: 'SECRET_CONFIGURED', level: 'OK', value: '' },
      { key: 'RECEIPTS_ARRIVING', level: 'WARN', value: 'No receipt for 6 h' },
      { key: 'NEW_CHECK', level: 'FAIL', value: '' },
    ],
    ...over,
  },
  aisensyCapabilities: [
    { operation: 'CAMPAIGN_DELETE', supported: false, reason: 'AiSensy offers no API to delete a campaign' },
    { operation: 'TEMPLATE_DELETE', supported: true, reason: '' },
  ],
});

describe('DeliveryDiagnostics', () => {
  it('shows each check, the 24-hour counts, the reconciler and what AiSensy cannot do', () => {
    m.health = health();
    renderWithProviders(<DeliveryDiagnostics />);
    expect(screen.getByText('Webhook secret set')).toBeInTheDocument();
    expect(screen.getByText('No receipt for 6 h')).toBeInTheDocument();
    expect(screen.getByText('NEW_CHECK')).toBeInTheDocument();
    expect(screen.getAllByText('Needs a look').length).toBeGreaterThan(0);
    expect(screen.getByText('Refused').closest('div')?.parentElement).toHaveTextContent('3');
    expect(screen.getAllByText('Never')).toHaveLength(2);
    expect(screen.getByText('AiSensy offers no API to delete a campaign')).toBeInTheDocument();
    expect(screen.getByText('Not supported')).toBeInTheDocument();
    expect(screen.getByText('Supported')).toBeInTheDocument();
  });

  it('asks AiSensy about waiting messages and re-reads the health', async () => {
    m.health = health();
    renderWithProviders(<DeliveryDiagnostics />);
    m.reconcile.mockResolvedValueOnce({ data: { reconcileWhatsappDelivery: 4 } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy about waiting messages' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Asked AiSensy about 4 messages', 'success'));
    expect(m.refetch).toHaveBeenCalled();

    m.reconcile.mockResolvedValueOnce({ data: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy about waiting messages' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Asked AiSensy about 0 messages', 'success'));

    m.reconcile.mockRejectedValueOnce(new Error('forbidden'));
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy about waiting messages' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: forbidden', 'error'));
  });

  it('shows a loader, an error, or nothing at all as the query stands', () => {
    m.healthLoading = true;
    const first = renderWithProviders(<DeliveryDiagnostics />);
    expect(first.container.querySelector('.MuiSkeleton-root')).not.toBeNull();
    first.unmount();

    m.healthLoading = false;
    const empty = renderWithProviders(<DeliveryDiagnostics />);
    expect(empty.container).toBeEmptyDOMElement();
    empty.unmount();

    m.healthError = new Error('down');
    renderWithProviders(<DeliveryDiagnostics />);
    expect(screen.getByText('Could not load the health checks')).toBeInTheDocument();
  });
});

const input = { wa_campaign_name: 'app_download_test', destination: '918791234693', user_name: 'Asha', template_params: ['Asha'], media: null, buttons: [] };
const preflight = (over: object = {}) => ({
  whatsappTestPreflight: {
    ok: false,
    checks: [
      { key: 'CAMPAIGN', level: 'OK', detail: '' },
      { key: 'CONSENT', level: 'FAIL', detail: 'This number opted out on 2026-11-30' },
    ],
    template_name: 'duncit_app_download_community_v2',
    template_status: 'APPROVED',
    template_category: 'MARKETING',
    campaign_status: 'LIVE',
    estimated_cost: 0.86,
    preview: null,
    ...over,
  },
});

describe('TestPreflight', () => {
  it('runs the checks for exactly this test and shows why it would be refused', async () => {
    const view = render(<TestPreflight input={input} />);
    fireEvent.click(screen.getByRole('button', { name: 'Check before sending' }));
    expect(m.lazy).toHaveBeenCalledWith({ variables: { input } });

    m.lazyState = { data: preflight(), loading: false, error: undefined };
    view.rerender(<TestPreflight input={input} />);
    expect(await screen.findByText('This test would be refused. Fix the checks marked Broken first.')).toBeInTheDocument();
    expect(screen.getByText('Number has not opted out')).toBeInTheDocument();
    expect(screen.getByText('This number opted out on 2026-11-30')).toBeInTheDocument();
    expect(screen.getByText('Estimated cost: ₹0.86')).toBeInTheDocument();
  });

  it('says a clean check is still a billed message, and drops the answer once the form changes', () => {
    const view = render(<TestPreflight input={input} />);
    fireEvent.click(screen.getByRole('button', { name: 'Check before sending' }));
    m.lazyState = { data: preflight({ ok: true, checks: [{ key: 'PARAMS', level: 'OK', detail: '' }] }), loading: false, error: undefined };
    view.rerender(<TestPreflight input={input} />);
    expect(screen.getByText('Nothing would stop this test. It is still a real, billed message.')).toBeInTheDocument();

    view.rerender(<TestPreflight input={{ ...input, destination: '919000000000' }} />);
    expect(screen.queryByText(/Nothing would stop this test/)).not.toBeInTheDocument();
  });

  it('reports when the checks themselves could not run', () => {
    const view = render(<TestPreflight input={input} />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Check before sending' }));
    });
    m.lazyState = { data: undefined, loading: false, error: new Error('Forbidden') };
    view.rerender(<TestPreflight input={input} />);
    expect(screen.getByText('Could not run the checks: Forbidden')).toBeInTheDocument();
  });
});
