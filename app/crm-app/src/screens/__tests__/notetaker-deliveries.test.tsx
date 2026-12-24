import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DELIVERIES_POLL_MS } from '@/features/notetaker/useDeliveries';
import * as docs from '@/graphql/notetaker';
import { fallbackT } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { DeliveriesTab } from '../notetaker/meeting/DeliveriesTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A meeting's Deliveries tab: what its console's send rules sent to others, with Send again and Cancel. */

const request = gqlRequest as jest.Mock;
const ROW = {
  id: 'd1',
  rule_id: 'rule-1',
  rule_label: 'Sales team email',
  channel: 'EMAIL',
  content: 'MOM',
  target: 'sales@duncit.com',
  run_at: '2026-12-24T10:00:00.000Z',
  status: 'SENT',
  attempts: 1,
  error: '',
  sent_at: '2026-12-24T10:00:05.000Z',
};
let rows: Record<string, unknown>[];
let failWith: Error | null;
const serve = () =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    if (doc === docs.CrmAppNotetakerDeliveriesDocument) return { notetakerDeliveries: rows };
    if (
      doc === docs.CrmAppNotetakerDeliveryRetryDocument ||
      doc === docs.CrmAppNotetakerDeliveryCancelDocument
    ) {
      if (failWith) throw failWith;
      const retry = doc === docs.CrmAppNotetakerDeliveryRetryDocument;
      rows = rows.map((row) =>
        row.id === vars.id ? { ...row, status: retry ? 'PENDING' : 'CANCELLED' } : row,
      );
      return { ok: { id: vars.id } };
    }
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const show = () => renderWithTheme(<DeliveriesTab meetingId="m1" />);

beforeEach(() => {
  jest.clearAllMocks();
  rows = [{ ...ROW }];
  failWith = null;
  serve();
});

describe('Deliveries tab', () => {
  it('asks for the meeting’s deliveries and shows each: rule, channel, recipient, time and state', async () => {
    rows = [
      { ...ROW },
      {
        ...ROW,
        id: 'd2',
        rule_label: '',
        rule_id: 'rule-2',
        channel: 'WHATSAPP',
        target: '919876543210',
        status: 'FAILED',
        error: 'Template not approved.',
      },
    ];
    show();
    expect(await screen.findByTestId('deliveries-tab')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerDeliveriesDocument)[0]?.[1]).toEqual({ meeting_id: 'm1' });
    expect(screen.getByText('Sales team email')).toBeOnTheScreen();
    expect(screen.getByText('Email · sales@duncit.com')).toBeOnTheScreen();
    expect(screen.getByTestId('delivery-status-d1')).toHaveTextContent('Sent');
    expect(screen.getByText('rule-2')).toBeOnTheScreen();
    expect(screen.getByText('WhatsApp · 919876543210')).toBeOnTheScreen();
    expect(screen.getByTestId('delivery-status-d2')).toHaveTextContent('Failed');
    expect(screen.getByText('Template not approved.')).toBeOnTheScreen();
  });

  it('words every state and every channel as the portal does, each its own', async () => {
    const STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'];
    const CHANNELS = ['EMAIL', 'SLACK', 'WHATSAPP'];
    rows = STATUSES.map((status, i) => ({
      ...ROW,
      id: `s${i}`,
      status,
      channel: CHANNELS[i % 3],
      target: `t${i}`,
    }));
    show();
    await screen.findByTestId('deliveries-tab');
    STATUSES.forEach((status, i) => {
      expect(screen.getByTestId(`delivery-status-s${i}`)).toHaveTextContent(
        fallbackT(`notetaker.delivery.status.${status}`),
      );
      expect(
        screen.getByText(
          `${fallbackT(`notetaker.delivery.channelOption.${CHANNELS[i % 3]}`)} · t${i}`,
        ),
      ).toBeOnTheScreen();
    });
  });

  it('says nothing is sent when no rule applied, and why the list could not be read, with a retry', async () => {
    rows = [];
    const { unmount } = show();
    expect(await screen.findByText(fallbackT('notetaker.delivery.panelEmpty'))).toBeOnTheScreen();
    unmount();
    request.mockRejectedValueOnce(new Error('Deliveries refused.'));
    show();
    expect(await screen.findByText('Deliveries refused.')).toBeOnTheScreen();
    rows = [{ ...ROW }];
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(await screen.findByTestId('deliveries-tab')).toBeOnTheScreen();
  });

  it('offers Send again for a settled message and Cancel for a waiting one, never for one on its way', async () => {
    rows = [
      { ...ROW },
      { ...ROW, id: 'd2', status: 'PENDING' },
      { ...ROW, id: 'd3', status: 'SENDING' },
    ];
    show();
    await screen.findByTestId('deliveries-tab');
    expect(screen.getByTestId('delivery-retry-d1')).toBeOnTheScreen();
    expect(screen.queryByTestId('delivery-cancel-d1')).toBeNull();
    expect(screen.getByTestId('delivery-cancel-d2')).toBeOnTheScreen();
    expect(screen.queryByTestId('delivery-retry-d2')).toBeNull();
    expect(screen.queryByTestId('delivery-retry-d3')).toBeNull();
    expect(screen.queryByTestId('delivery-cancel-d3')).toBeNull();
  });

  it('sends a message again, says so and reads the list again', async () => {
    show();
    await screen.findByTestId('delivery-retry-d1');
    await act(async () => fireEvent.press(screen.getByTestId('delivery-retry-d1')));
    expect(callsTo(docs.CrmAppNotetakerDeliveryRetryDocument)[0]?.[1]).toEqual({ id: 'd1' });
    expect(await screen.findByTestId('delivery-done')).toHaveTextContent(
      fallbackT('notetaker.toast.deliveryRetried'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('delivery-status-d1')).toHaveTextContent('Waiting'),
    );
    expect(callsTo(docs.CrmAppNotetakerDeliveriesDocument).length).toBeGreaterThan(1);
  });

  it('cancels a waiting message and says so', async () => {
    rows = [{ ...ROW, status: 'PENDING' }];
    show();
    await screen.findByTestId('delivery-cancel-d1');
    await act(async () => fireEvent.press(screen.getByTestId('delivery-cancel-d1')));
    expect(callsTo(docs.CrmAppNotetakerDeliveryCancelDocument)[0]?.[1]).toEqual({ id: 'd1' });
    expect(await screen.findByTestId('delivery-done')).toHaveTextContent(
      fallbackT('notetaker.toast.deliveryCancelled'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('delivery-status-d1')).toHaveTextContent('Cancelled'),
    );
  });

  it('shows the server’s words when a call is refused, and nothing as done', async () => {
    failWith = new Error('A message that is waiting or being sent cannot be sent again.');
    show();
    await screen.findByTestId('delivery-retry-d1');
    await act(async () => fireEvent.press(screen.getByTestId('delivery-retry-d1')));
    expect(await screen.findByTestId('delivery-error')).toHaveTextContent(/cannot be sent again/);
    expect(screen.queryByTestId('delivery-done')).toBeNull();
    expect(screen.getByTestId('delivery-retry-d1').props.accessibilityState?.disabled).toBeFalsy();
  });

  it('reads the list again every ten seconds while a message waits, and stops when all are settled', async () => {
    rows = [{ ...ROW, status: 'PENDING' }];
    jest.useFakeTimers();
    try {
      show();
      await screen.findByTestId('deliveries-tab');
      const before = callsTo(docs.CrmAppNotetakerDeliveriesDocument).length;
      await act(async () => {
        jest.advanceTimersByTime(DELIVERIES_POLL_MS);
      });
      expect(callsTo(docs.CrmAppNotetakerDeliveriesDocument)).toHaveLength(before + 1);
      rows = [{ ...ROW, status: 'SENT' }];
      await act(async () => {
        jest.advanceTimersByTime(DELIVERIES_POLL_MS);
      });
      const settled = callsTo(docs.CrmAppNotetakerDeliveriesDocument).length;
      await act(async () => {
        jest.advanceTimersByTime(DELIVERIES_POLL_MS * 3);
      });
      expect(callsTo(docs.CrmAppNotetakerDeliveriesDocument)).toHaveLength(settled);
    } finally {
      jest.useRealTimers();
    }
  });
});
