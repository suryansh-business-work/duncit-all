import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deliveryMessage, deliveryRow } from '../mocks/delivery.mock';
import { renderWithProviders } from '../testkit';
import type { DeliveryMessage } from '../../src/pages/whatsapp-page/wa-delivery/queries';

const m = vi.hoisted(() => ({
  message: null as unknown,
  loading: false,
  queryVars: [] as unknown[],
  refetch: vi.fn(() => Promise.resolve()),
  refresh: vi.fn(),
  retry: vi.fn(),
  confirm: vi.fn(),
  notify: vi.fn(),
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
    useQuery: (_doc: unknown, options: { variables: unknown; skip?: boolean }) => {
      m.queryVars.push(options);
      return { data: options.skip ? undefined : { whatsappDeliveryMessage: m.message }, loading: m.loading, refetch: m.refetch };
    },
    useMutation: (doc: unknown) => (doc === queries.REFRESH_WHATSAPP_DELIVERY ? [m.refresh, { loading: false }] : [m.retry, { loading: false }]),
  };
});

import DeliveryDrawer from '../../src/pages/whatsapp-page/wa-delivery/DeliveryDrawer';

const open = (message: DeliveryMessage | null, tab = 'summary') => {
  m.message = message;
  const onClose = vi.fn();
  const onChanged = vi.fn();
  renderWithProviders(<DeliveryDrawer row={deliveryRow()} onClose={onClose} onChanged={onChanged} />, {
    initialEntries: [`/?selectedtab_delivery=${tab}`],
  });
  return { onClose, onChanged };
};

beforeEach(() => {
  m.loading = false;
  m.queryVars = [];
  for (const fn of [m.refetch, m.refresh, m.retry, m.confirm, m.notify]) fn.mockReset();
  m.refetch.mockResolvedValue(undefined);
});

describe('DeliveryDrawer', () => {
  it('stays closed and asks for nothing without a row', () => {
    renderWithProviders(<DeliveryDrawer row={null} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(m.queryVars.at(-1)).toMatchObject({ skip: true, variables: { kind: '', id: '' } });
  });

  it('asks for the row by its kind and id, and says when the message is gone', () => {
    open(null);
    expect(m.queryVars.at(-1)).toMatchObject({ skip: false, variables: { kind: 'MESSAGE', id: 'm1' } });
    expect(screen.getByText('This message is no longer kept.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'WhatsApp message' })).toBeInTheDocument();
  });

  it('shows a spinner while the first load is running', () => {
    m.loading = true;
    open(null);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('summarises who, what, how sure, the cost and who sent it', () => {
    const { onClose } = open(
      deliveryMessage({
        initiated_by_name: 'Priya',
        actual_cost: 0.8,
        last_checked_at: '2026-12-01T11:00:00.000Z',
        retries: [
          { id: 'r1', created_at: '2026-12-01T12:00:00.000Z', delivery_status: 'SUBMITTED' },
          { id: 'r2', created_at: null, delivery_status: 'FAILED' },
        ],
      })
    );
    expect(screen.getByRole('heading', { name: 'Asha' })).toBeInTheDocument();
    expect(screen.getByText('Only the provider’s acceptance is known')).toBeInTheDocument();
    expect(screen.getByText('Asha · 918791234693')).toBeInTheDocument();
    expect(screen.getByText('duncit_app_download_community_v2 · en')).toBeInTheDocument();
    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(screen.getByText('₹0.80')).toBeInTheDocument();
    expect(screen.getByText(/· Submitted\s+— · Failed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('names the platform as sender and leaves empty fields out', () => {
    open(deliveryMessage({ category: '', msg_rate: 0, recipient_name: '' }));
    expect(screen.getByRole('heading', { name: '918791234693' })).toBeInTheDocument();
    expect(screen.getByText('The platform')).toBeInTheDocument();
    expect(screen.getByText('Not reported')).toBeInTheDocument();
    expect(screen.queryByText('Category')).not.toBeInTheDocument();
    expect(screen.queryByText('Rate at send time')).not.toBeInTheDocument();
  });

  it('switches between the five views', () => {
    open(deliveryMessage());
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
    expect(screen.getByRole('list', { name: 'Timeline' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Webhook events' }));
    expect(screen.getByText(/WhatsApp has reported nothing about this message yet/)).toBeInTheDocument();
  });

  it('asks AiSensy again and says whether anything changed', async () => {
    const { onChanged } = open(deliveryMessage());
    m.refresh.mockResolvedValueOnce({ data: { refreshWhatsappDeliveryStatus: { id: 'm1', error: '', found: [{ matched: 'x', changed: true, state: 'DELIVERED' }], message: null } } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('AiSensy was asked again', 'success'));
    expect(m.refresh).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(onChanged).toHaveBeenCalled();
    expect(m.refetch).toHaveBeenCalled();

    m.refresh.mockResolvedValueOnce({ data: { refreshWhatsappDeliveryStatus: { id: 'm1', error: '', found: [], message: null } } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('AiSensy has reported nothing new yet', 'info'));

    m.refresh.mockResolvedValueOnce({ data: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledTimes(3));
  });

  it('reports what AiSensy or the network said when asking again fails', async () => {
    open(deliveryMessage());
    m.refresh.mockResolvedValueOnce({ data: { refreshWhatsappDeliveryStatus: { id: 'm1', error: 'PROJECT_API_NOT_CONFIGURED', found: [], message: null } } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: PROJECT_API_NOT_CONFIGURED', 'error'));
    m.refresh.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Ask AiSensy again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: offline', 'error'));
  });

  it('cannot ask again or copy when the message does not allow it', () => {
    open(deliveryMessage({ can_refresh: false, message_id: '' }));
    expect(screen.getByRole('button', { name: 'Ask AiSensy again' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy message id' })).toBeDisabled();
  });

  it('copies the message id, and says so when the clipboard refuses', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText }, configurable: true });
    open(deliveryMessage());
    fireEvent.click(screen.getByRole('button', { name: 'Copy message id' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Copied', 'success'));
    expect(writeText).toHaveBeenCalledWith('d3bca25a-6cc2-4f7e-9030-2d396b75e48c');
    fireEvent.click(screen.getByRole('button', { name: 'Copy message id' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: denied', 'error'));
  });

  it('will not send a message again that did not fail, and says why', () => {
    open(deliveryMessage({ retry_block: 'NOT_FAILED' }));
    const retry = screen.getByRole('button', { name: 'Send again' });
    expect(retry).toBeDisabled();
    expect(retry.parentElement).toHaveAttribute('aria-label', 'Only a failed or rejected message can be sent again.');
  });

  it('sends a failed message again only after the paid-message confirm', async () => {
    const { onChanged } = open(deliveryMessage({ delivery_status: 'FAILED', retry_block: '' }));
    m.confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalled());
    expect(m.confirm.mock.calls[0][0]).toMatchObject({ title: 'Send this message again?', confirmColor: 'warning' });
    expect(m.confirm.mock.calls[0][0].message).toContain('918791234693');
    expect(m.retry).not.toHaveBeenCalled();

    m.confirm.mockResolvedValue(true);
    m.retry.mockResolvedValueOnce({ data: { retryWhatsappMessage: { log_id: 'n1', delivery_status: 'SUBMITTED', message_id: 'x', reason: '' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Sent again: AiSensy accepted it', 'success'));
    expect(m.retry).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(onChanged).toHaveBeenCalled();

    m.retry.mockResolvedValueOnce({ data: { retryWhatsappMessage: { log_id: 'n2', delivery_status: 'REJECTED', message_id: '', reason: 'Wallet empty' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('AiSensy refused it: Wallet empty', 'warning'));

    m.retry.mockResolvedValueOnce({ data: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('AiSensy refused it: ', 'warning'));

    m.retry.mockRejectedValueOnce(new Error('OPTED_OUT'));
    fireEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('That did not work: OPTED_OUT', 'error'));
  });
});

describe('drawer views', () => {
  it('draws the preview with media, header, footer, replies and both links of each button', () => {
    open(deliveryMessage(), 'preview');
    const preview = screen.getByTestId('delivery-preview');
    expect(within(preview).getByText('Hi Asha, download the app')).toBeInTheDocument();
    expect(within(preview).getByRole('link', { name: 'https://cdn.example.com/banner.png' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(preview).getByText('Join Duncit')).toBeInTheDocument();
    expect(within(preview).getByText('Reply STOP to opt out')).toBeInTheDocument();
    expect(within(preview).getByText('https://duncit.com/c3s5xTnB')).toBeInTheDocument();
    expect(within(preview).getByText('The value of this link was not recorded.')).toBeInTheDocument();
    expect(within(preview).getByText('Later')).toBeInTheDocument();
    expect(within(preview).getByText('Not now')).toBeInTheDocument();
  });

  it('warns about values the message never carried and draws a bare preview', () => {
    const base = deliveryMessage().preview;
    open(deliveryMessage({ preview: base && { ...base, header: '', media_url: '', footer: '', buttons: [], replies: [], missing_params: [2, 3] } }), 'preview');
    expect(screen.getByText('No value was recorded for {{2}}, {{3}}.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the free text of an OpenWA message, or why there is no preview', () => {
    open(deliveryMessage({ preview: null, text: 'Hello from OpenWA' }), 'preview');
    expect(screen.getByText('Hello from OpenWA')).toBeInTheDocument();
  });

  it('says why a template message has no preview', () => {
    open(deliveryMessage({ preview: null, preview_unavailable: 'TEMPLATE_NOT_FOUND' }), 'preview');
    expect(screen.getByText('No preview: TEMPLATE_NOT_FOUND')).toBeInTheDocument();
  });

  it('lists the timeline with each source, or says nothing has happened', () => {
    open(deliveryMessage(), 'timeline');
    const list = screen.getByRole('list', { name: 'Timeline' });
    expect(within(list).getByText('Delivered')).toBeInTheDocument();
    expect(within(list).getByText('WEBHOOK')).toBeInTheDocument();
    expect(within(list).getByText('receipt.delivered')).toBeInTheDocument();
  });

  it('says so when the timeline is empty', () => {
    open(deliveryMessage({ timeline: [] }), 'timeline');
    expect(screen.getByText('Nothing has happened to this message yet.')).toBeInTheDocument();
  });

  it('shows AiSensy’s answer and its API calls, a failed call in red', () => {
    open(
      deliveryMessage({
        provider_response: '{"submitted_message_id":"d3bca25a"}',
        api_calls: [
          { id: 'a1', at: '2026-12-01T10:00:00.000Z', operation: 'CAMPAIGN_SEND', status_code: 200, ok: true, error: '', duration_ms: 120 },
          { id: 'a2', at: '2026-12-01T10:02:00.000Z', operation: 'ANALYTICS', status_code: null, ok: false, error: 'timeout', duration_ms: 5000 },
        ],
      }),
      'provider'
    );
    expect(screen.getByText('{"submitted_message_id":"d3bca25a"}')).toBeInTheDocument();
    expect(screen.getByText('CAMPAIGN_SEND · 200 · 120 ms')).toBeInTheDocument();
    expect(screen.getByText('ANALYTICS · — · 5000 ms')).toBeInTheDocument();
    expect(screen.getByText(/timeout/)).toBeInTheDocument();
  });

  it('says when no answer or API call was logged', () => {
    open(deliveryMessage(), 'provider');
    expect(screen.getByText('AiSensy’s answer to the send was not logged.')).toBeInTheDocument();
    expect(screen.getByText('No AiSensy API call was logged for this message.')).toBeInTheDocument();
  });

  it('lists each webhook post with result, processing, state and failure', () => {
    open(
      deliveryMessage({
        webhook_events: [
          { id: 'w1', at: '2026-12-01T10:01:00.000Z', event: 'receipt.failed', result: 'ACCEPTED', processing_status: 'PROCESSED', delivery_state: 'FAILED', receipt_status: 'failed', failure_code: '131030', failure_reason: 'Not in allowed list', error: '', replay_count: 0 },
          { id: 'w2', at: '2026-12-01T10:02:00.000Z', event: 'unknown', result: 'REJECTED', processing_status: '', delivery_state: '', receipt_status: '', failure_code: '', failure_reason: '', error: '', replay_count: 0 },
        ],
      }),
      'webhooks'
    );
    const list = screen.getByRole('list', { name: 'Webhook events' });
    expect(within(list).getByText('receipt.failed')).toBeInTheDocument();
    expect(within(list).getByText('Processed')).toBeInTheDocument();
    expect(within(list).getByText('Failed')).toBeInTheDocument();
    expect(within(list).getByText('Refused')).toBeInTheDocument();
    expect(within(list).getByText('131030 · Not in allowed list')).toBeInTheDocument();
  });
});
