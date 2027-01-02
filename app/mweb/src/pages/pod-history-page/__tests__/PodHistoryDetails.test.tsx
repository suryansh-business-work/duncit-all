import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import PodHistoryDetails from '../PodHistoryDetails';
import { PUBLIC_APP_SETTINGS } from '../../../utils/dateFormat';
import {
  POD_HISTORY_BOOKING_TICKET,
  POD_HISTORY_INVOICE_PDF,
  POD_HISTORY_PAYMENT,
  POD_HISTORY_TICKET_FOR_POD,
  POD_HISTORY_TICKET_PDF,
  type PodHistoryItem,
} from '../queries';
import { MY_PRODUCT_ORDERS_FOR_POD } from '../productOrders';
import { gql } from '@apollo/client';
import type { PodBackoutRequestInput, PodParticipationFields } from '@duncit/utils';

const notifyMock = vi.fn();
vi.mock('../../../components/notify', () => ({
  notify: (...args: unknown[]) => notifyMock(...args),
}));

const PUBLIC_FINANCE = gql`
  query PublicFinanceSettingsForPricing {
    publicFinanceSettings {
      platform_fee_pct
      gst_pct
      currency_symbol
      default_backout_deduction_pct
    }
  }
`;

const appSettingsMock = {
  request: { query: PUBLIC_APP_SETTINGS },
  result: {
    data: {
      publicAppSettings: {
        date_format: 'dd MMM yyyy',
        time_format: 'hh:mm a',
        time_zone: 'Asia/Kolkata',
        min_birth_year: 1940,
        max_birth_year: 2012,
        draft_retention_days: 3,
      },
    },
  },
};

const financeMock = {
  request: { query: PUBLIC_FINANCE },
  result: {
    data: {
      publicFinanceSettings: {
        platform_fee_pct: 5,
        gst_pct: 18,
        currency_symbol: '₹',
        default_backout_deduction_pct: 10,
      },
    },
  },
};

const ordersMock = (podId: string) => ({
  request: { query: MY_PRODUCT_ORDERS_FOR_POD, variables: { podId } },
  result: { data: { myProductOrdersForPod: [] } },
});

const bookingTicketMock = (podId: string, ticket: Record<string, unknown> | null = null) => ({
  request: { query: POD_HISTORY_BOOKING_TICKET, variables: { podId } },
  result: {
    data: {
      myEventTicketForPod: ticket && {
        id: 'tk-1',
        seats: 1,
        venue_name: 'Green Hall',
        venue_address: '12 Park Road',
        qr_token_image: 'data:image/png;base64,UVI=',
        ...ticket,
      },
    },
  },
});

const paymentMock = (id: string, payment: Record<string, unknown> | null = null) => ({
  request: { query: POD_HISTORY_PAYMENT, variables: { id } },
  result: {
    data: {
      myPayment: payment && {
        id,
        total: 450,
        coupon_discount: 0,
        coins_redeemed: 0,
        currency_symbol: '₹',
        ...payment,
      },
    },
  },
});

const basePod = (over: Record<string, unknown> = {}) => ({
  id: 'pod-doc-1',
  pod_id: 'pod-1',
  club_slug: 'club-x',
  pod_title: 'Sunset Yoga',
  pod_date_time: '2099-08-01T10:00:00.000Z',
  pod_end_date_time: '2099-08-01T12:00:00.000Z',
  pod_amount: 500,
  pod_type: 'PAID',
  is_deleted: false,
  no_of_spots: 10,
  pod_images_and_videos: [{ url: 'https://img/x.jpg', type: 'IMAGE' }],
  club: { id: 'c1', category_id: 'cat', super_category_id: 'sup' },
  ...over,
});

/** A booking with one backout on it, in whatever state the case needs. */
const participationWith = (
  backout: Partial<PodBackoutRequestInput>,
): PodParticipationFields => ({
  joined_at: '2026-01-01T10:00:00.000Z',
  attended: false,
  attendance_recorded: false,
  pod_cancelled_by: null,
  pod_cancelled_at: null,
  cancel_refund_status: 'NONE',
  backouts: [
    {
      backout_no: 'DUN-BKO-000001',
      status: 'IN_PROCESS',
      attempt_no: 1,
      seats: 1,
      seats_before: 1,
      refund_amount: 450,
      refund_status: 'NONE',
      refund_processed_at: null,
      created_at: '2026-01-02T10:00:00.000Z',
      events: [],
      ...backout,
    },
  ],
});

const baseItem = (over: Partial<PodHistoryItem> = {}): PodHistoryItem =>
  (({
    id: 'mem-1',
    status: 'JOINED',
    joined_at: '2026-01-01T10:00:00.000Z',
    backed_out_at: null,
    payment_id: 'pay-1',
    refund_status: 'NONE',
    refund_payment_id: null,
    referral_token: null,
    source: 'WEB',
    pod: basePod(),
    ...over
  }) as PodHistoryItem);

const renderIt = (
  item: PodHistoryItem,
  extraMocks: unknown[] = [],
  handlers: {
    onBackout?: () => void;
    onRejoin?: () => void;
    onCancelSpot?: () => void;
    backingOut?: boolean;
    rejoining?: boolean;
    cancellingSpot?: boolean;
    cancelSpotMaxed?: boolean;
  } = {},
  facts: { ticket?: Record<string, unknown>; payment?: Record<string, unknown> } = {},
) => {
  const onBackout = handlers.onBackout ?? vi.fn();
  const onRejoin = handlers.onRejoin ?? vi.fn();
  const onCancelSpot = handlers.onCancelSpot ?? vi.fn();
  const mocks = [
    appSettingsMock,
    financeMock,
    ...(item.pod?.id ? [ordersMock(item.pod.id), bookingTicketMock(item.pod.id, facts.ticket ?? null)] : []),
    ...(item.payment_id ? [paymentMock(item.payment_id, facts.payment ?? null)] : []),
    ...extraMocks,
  ];
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter>
        <PodHistoryDetails
          item={item}
          backingOut={handlers.backingOut ?? false}
          rejoining={handlers.rejoining ?? false}
          onBackout={onBackout}
          onRejoin={onRejoin}
          cancellingSpot={handlers.cancellingSpot ?? false}
          cancelSpotMaxed={handlers.cancelSpotMaxed}
          onCancelSpot={onCancelSpot}
        />
      </MemoryRouter>
    </MockedProvider>,
  );
  return { onBackout, onRejoin, onCancelSpot };
};

beforeEach(() => {
  notifyMock.mockReset();
});

describe('PodHistoryDetails', () => {
  it('renders a populated JOINED booking with paid amount, status/refund chips and actions', () => {
    renderIt(baseItem());
    expect(screen.getByText('Sunset Yoga')).toBeInTheDocument();
    expect(screen.getByText('Joined')).toBeInTheDocument();
    // Nobody asked for a refund on this booking, so it has none to report.
    expect(screen.queryByText('Refund: Not started')).not.toBeInTheDocument();
    expect(screen.getByText(/Paid pod/)).toBeInTheDocument();
    // The pod page tile points at the SEO url
    expect(screen.getByTestId('ph-pod-details')).toHaveTextContent('Pod page');
    expect(screen.getByTestId('ph-pod-details')).toHaveAttribute('href', '/club/club-x/pod/pod-1');
    // Ticket tile shows for JOINED; a screen reader hears what the file holds
    expect(screen.getByTestId('ph-ticket')).toHaveAccessibleName('Ticket & invoice');
    expect(screen.getByTestId('ph-ticket')).toHaveTextContent(/^Ticket$/);
    // Timeline + terms
    expect(screen.getByText('Timeline')).toBeInTheDocument();
    expect(screen.getByText(/Backout Terms/)).toBeInTheDocument();
    // Support link carries the payment category + membership id
    const supportLink = screen.getByTestId('ph-support');
    expect(supportLink).toHaveTextContent('Support');
    expect(supportLink.getAttribute('href')).toContain('category=PAYMENT');
    expect(supportLink.getAttribute('href')).toContain('podId=pod-doc-1');
  });

  it('leads with the cover and its status, then how many seats were booked', () => {
    renderIt(baseItem({ seats: 3 }));
    const cover = screen.getByTestId('ph-cover');
    expect(cover.querySelector('img[src*="x.jpg"]')).not.toBeNull();
    expect(cover).toHaveTextContent('Joined');
    expect(screen.getByText('Seats').parentElement).toHaveTextContent('Seats3');
  });

  it('says how many coins came back on a backout that spent them', () => {
    renderIt(baseItem({ participation: participationWith({ coins_refunded: 40, status: 'SPOT_FILLED' }) } as never));
    expect(screen.getByTestId('ph-coins-chip')).toHaveTextContent('40');
  });

  it('adds no chip row when there is nothing to report', () => {
    renderIt(baseItem({ seats: 1 }));
    expect(screen.queryByTestId('ph-coins-chip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ph-refund-chip')).not.toBeInTheDocument();
  });

  it('shows the free-pod label and event icon fallback when no image', () => {
    renderIt(baseItem({ pod: basePod({ pod_type: 'FREE', pod_images_and_videos: [] }) }));
    expect(screen.getByText('Free pod')).toBeInTheDocument();
  });

  it('renders removed-pod alert and hides pod-detail/backout actions when deleted', () => {
    renderIt(baseItem({ pod: basePod({ is_deleted: true }) }));
    expect(screen.getByText(/This pod was removed/)).toBeInTheDocument();
    expect(screen.queryByTestId('ph-pod-details')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ph-ticket')).not.toBeInTheDocument();
    expect(screen.queryByText('Backout Pod')).not.toBeInTheDocument();
    // Invoice + support still available
    expect(screen.getByTestId('ph-invoice')).toHaveTextContent('Invoice');
    expect(screen.getByTestId('ph-support')).toBeInTheDocument();
  });

  it('fires onBackout from the Backout button for a JOINED booking', () => {
    const { onBackout } = renderIt(baseItem());
    fireEvent.click(screen.getByText('Backout Pod'));
    expect(onBackout).toHaveBeenCalledOnce();
  });

  it('shows the backing-out label and disables the button while backing out', () => {
    renderIt(baseItem(), [], { backingOut: true });
    expect(screen.getByText('Backing out…')).toBeInTheDocument();
    expect(screen.getByTestId('ph-backout')).toBeDisabled();
  });

  it('offers Rejoin + replacement notice for a backed-out active pod and fires onRejoin', () => {
    const { onRejoin } = renderIt(
      baseItem({ status: 'BACKED_OUT', backed_out_at: '2026-02-01T10:00:00.000Z' }),
    );
    const rejoin = screen.getByText('Rejoin Pod');
    expect(rejoin).toBeInTheDocument();
    expect(screen.getByText('We are finding your replacement')).toBeInTheDocument();
    fireEvent.click(rejoin);
    expect(onRejoin).toHaveBeenCalledOnce();
  });

  it('shows the rejoining label while rejoining', () => {
    renderIt(baseItem({ status: 'BACKED_OUT' }), [], { rejoining: true });
    expect(screen.getByText('Rejoining…')).toBeInTheDocument();
  });

  it('shows the replacement notice for BACKOUT_IN_PROCESS', () => {
    renderIt(baseItem({ status: 'BACKOUT_IN_PROCESS' }));
    expect(screen.getByText('Backout in process')).toBeInTheDocument();
    expect(screen.getByText('We are finding your replacement')).toBeInTheDocument();
  });

  it('shows the pending-refund alert for a backed-out booking awaiting criteria', () => {
    renderIt(
      baseItem({
        status: 'BACKED_OUT',
        // The refund lives on the request now, not on the booking — the server
        // never writes the booking's copy for a partial backout.
        participation: participationWith({ status: 'SPOT_FILLED', refund_status: 'PENDING' }),
      })
    );
    expect(screen.getByText(/Refund is waiting for criteria completion/)).toBeInTheDocument();
  });

  it('drops every backout-lifecycle control once the pod has happened', () => {
    renderIt(
      baseItem({
        pod: basePod({
          pod_date_time: '2000-01-01T10:00:00.000Z',
          pod_end_date_time: '2000-01-01T11:00:00.000Z',
        }),
        // "Visited" needs a check-in at a pod that has happened — never the clock alone.
        participation: { ...participationWith({}), attended: true, attendance_recorded: true, backouts: [] },
      })
    );
    expect(screen.getByTestId('ph-status-chip')).toHaveTextContent('Visited');
    expect(screen.queryByText('Rejoin Pod')).not.toBeInTheDocument();
    expect(screen.queryByText('Backout Pod')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ph-refund')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ph-refund-chip')).not.toBeInTheDocument();
  });

  it('keeps the Joined label for a past pod nobody checked in at', () => {
    renderIt(
      baseItem({
        pod: basePod({
          pod_date_time: '2000-01-01T10:00:00.000Z',
          pod_end_date_time: '2000-01-01T11:00:00.000Z',
        }),
      })
    );
    expect(screen.getByTestId('ph-status-chip')).toHaveTextContent('Joined');
    expect(screen.queryByText('Visited')).not.toBeInTheDocument();
  });

  it('notifies the refund status when the Refund Status button is clicked', () => {
    renderIt(
      baseItem({
        participation: participationWith({ status: 'SPOT_FILLED', refund_status: 'PROCESSED' }),
      })
    );
    const refundButton = screen.getByTestId('ph-refund');
    expect(refundButton).toHaveTextContent('Refund: Refund initiated');
    fireEvent.click(refundButton);
    expect(notifyMock).toHaveBeenCalledWith('Refund status: Refund initiated', 'info');
  });

  it('downloads the invoice PDF on success', async () => {
    let downloadName = '';
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadName = this.download;
      });
    const invoiceMock = {
      request: { query: POD_HISTORY_INVOICE_PDF, variables: { id: 'pay-1' } },
      result: { data: { paymentInvoicePdfBase64: 'QkFTRTY0' } },
    };
    renderIt(baseItem(), [invoiceMock]);
    fireEvent.click(screen.getByText('Invoice'));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    expect(downloadName).toBe('pod-invoice-pay-1.pdf');
    expect(notifyMock).not.toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it('notifies an error when the invoice is not available', async () => {
    const invoiceMock = {
      request: { query: POD_HISTORY_INVOICE_PDF, variables: { id: 'pay-1' } },
      result: { data: { paymentInvoicePdfBase64: null } },
    };
    renderIt(baseItem(), [invoiceMock]);
    fireEvent.click(screen.getByText('Invoice'));
    await waitFor(() => expect(notifyMock).toHaveBeenCalledWith('Invoice not available', 'error'));
  });

  it('downloads the event ticket PDF on success', async () => {
    let downloadName = '';
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadName = this.download;
      });
    const ticketForPodMock = {
      request: { query: POD_HISTORY_TICKET_FOR_POD, variables: { podId: 'pod-doc-1' } },
      result: { data: { myEventTicketForPod: { id: 'tk-1', ticket_code: 'ABC123' } } },
    };
    const ticketPdfMock = {
      request: { query: POD_HISTORY_TICKET_PDF, variables: { id: 'tk-1' } },
      result: { data: { eventTicketPdfBase64: 'VElDS0VU' } },
    };
    renderIt(baseItem(), [ticketForPodMock, ticketPdfMock]);
    fireEvent.click(screen.getByTestId('ph-ticket'));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    expect(downloadName).toBe('ticket-and-invoice-ABC123.pdf');
    clickSpy.mockRestore();
  });

  it('notifies an error when no ticket exists for the booking', async () => {
    const ticketForPodMock = {
      request: { query: POD_HISTORY_TICKET_FOR_POD, variables: { podId: 'pod-doc-1' } },
      result: { data: { myEventTicketForPod: null } },
    };
    renderIt(baseItem(), [ticketForPodMock]);
    fireEvent.click(screen.getByTestId('ph-ticket'));
    await waitFor(() =>
      expect(notifyMock).toHaveBeenCalledWith('Ticket not available for this booking', 'error'),
    );
  });

  it('falls back to "Pod details" and a dead pod page tile when pod metadata is missing', () => {
    renderIt(baseItem({ pod: null, payment_id: null }));
    expect(screen.getByText('Pod details')).toBeInTheDocument();
    expect(screen.getByText('Date not available')).toBeInTheDocument();
    // The pod page tile is disabled (no slug/id)
    expect(screen.getByTestId('ph-pod-details')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Time').parentElement).toHaveTextContent('Time—');
  });
  describe('free pod', () => {
    const freePod = () => basePod({ pod_type: 'FREE', pod_amount: 0 });

    it('offers Cancel Spot instead of Backout on a joined booking and fires it', () => {
      const { onCancelSpot, onBackout } = renderIt(baseItem({ pod: freePod(), payment_id: null }));
      expect(screen.queryByTestId('ph-backout')).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('ph-cancel-spot'));
      expect(onCancelSpot).toHaveBeenCalledOnce();
      expect(onBackout).not.toHaveBeenCalled();
    });

    it('labels the download "Ticket", since a booking with no payment has no invoice', () => {
      renderIt(baseItem({ pod: freePod(), payment_id: null }));
      expect(screen.getByTestId('ph-ticket')).toHaveTextContent(/^Ticket$/);
      expect(screen.getByTestId('ph-ticket')).toHaveAccessibleName('Ticket');
    });

    it('shows the cancelling label and disables Cancel Spot while it runs', () => {
      renderIt(baseItem({ pod: freePod() }), [], { cancellingSpot: true });
      expect(screen.getByTestId('ph-cancel-spot')).toBeDisabled();
      expect(screen.getByTestId('ph-cancel-spot')).toHaveTextContent('Cancelling…');
    });

    it('keeps Cancel Spot, disabled, once every cancellation is used up — and does not fire it', () => {
      const { onCancelSpot } = renderIt(baseItem({ pod: freePod(), payment_id: null }), [], { cancelSpotMaxed: true });
      const button = screen.getByTestId('ph-cancel-spot');
      expect(button).toBeDisabled();
      expect(button).toHaveTextContent('Cancel Spot');
      fireEvent.click(button);
      expect(onCancelSpot).not.toHaveBeenCalled();
    });

    it('calls a cancelled spot what it is, offers Rejoin and promises no replacement or refund', () => {
      renderIt(
        baseItem({
          status: 'BACKED_OUT',
          pod: freePod(),
          participation: { joined_at: '2026-01-01T10:00:00.000Z', spot_cancelled_at: '2026-01-03T10:00:00.000Z' },
        }),
      );
      expect(screen.getByTestId('ph-status-chip')).toHaveTextContent('Spot cancelled');
      expect(screen.getByTestId('ph-rejoin')).toBeInTheDocument();
      expect(screen.queryByTestId('ph-cancel-spot')).not.toBeInTheDocument();
      expect(screen.queryByText('We are finding your replacement')).not.toBeInTheDocument();
      expect(screen.queryByTestId('ph-refund')).not.toBeInTheDocument();
      expect(screen.getByText('Spot Cancelled')).toBeInTheDocument();
    });

    it('keeps Backout and no Cancel Spot on the same booking of a paid pod', () => {
      renderIt(baseItem());
      expect(screen.getByTestId('ph-backout')).toBeInTheDocument();
      expect(screen.queryByTestId('ph-cancel-spot')).not.toBeInTheDocument();
    });
  });

  describe('a booking still to come', () => {
    it('shows what was paid, where to go with a map, and the code for the door', async () => {
      renderIt(baseItem({ seats: 2, pod: basePod({ locality: 'Gomti Nagar' }) }), [], {}, {
        ticket: {},
        payment: {},
      });
      expect(await screen.findByTestId('ph-ticket-stub')).toHaveTextContent('Show this at the venue');
      expect(screen.getByTestId('ph-ticket-stub')).toHaveTextContent('Ticket for 2 seats');
      expect(screen.getByRole('img', { name: 'Show this at the venue' })).toHaveAttribute(
        'src',
        'data:image/png;base64,UVI=',
      );
      await waitFor(() => expect(screen.getByTestId('ph-summary-price')).toHaveTextContent(/Paid.*450/));
      expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/1 Aug/);
      expect(screen.getByTestId('ph-venue')).toHaveTextContent('Green Hall, Gomti Nagar');
      expect(screen.getByTestId('ph-map')).toHaveAttribute(
        'href',
        'https://www.google.com/maps/dir/?api=1&destination=Green%20Hall%2C%2012%20Park%20Road',
      );
      // The breakdown belongs to a pod that has happened.
      expect(screen.queryByTestId('ph-payment')).not.toBeInTheDocument();
      expect(screen.queryByTestId('ph-rate')).not.toBeInTheDocument();
      expect(screen.queryByTestId('ph-photos')).not.toBeInTheDocument();
    });

    it('admits one on a one-seat ticket and draws no map without a venue', async () => {
      renderIt(baseItem({ pod: basePod({ zone_name: 'North' }) }), [], {}, {
        ticket: { venue_name: null, venue_address: null },
      });
      expect(await screen.findByTestId('ph-ticket-stub')).toHaveTextContent('Ticket for 1 seat');
      expect(screen.getByTestId('ph-venue')).toHaveTextContent('North');
      expect(screen.queryByTestId('ph-map')).not.toBeInTheDocument();
      expect(screen.getByTestId('ph-summary-price')).toHaveTextContent('Price');
    });

    it('shows no door code for a booking that was backed out of', async () => {
      renderIt(baseItem({ status: 'BACKED_OUT' }), [], {}, { ticket: {} });
      expect(await screen.findByTestId('ph-venue')).toHaveTextContent('Green Hall');
      expect(screen.queryByTestId('ph-ticket-stub')).not.toBeInTheDocument();
    });
  });

  describe('a pod the member went to', () => {
    const gone = (over: Record<string, unknown> = {}) =>
      basePod({
        pod_date_time: '2000-01-01T10:00:00.000Z',
        pod_end_date_time: '2000-01-01T11:00:00.000Z',
        ...over,
      });

    it('can be rated, shows its photos and breaks the payment down', async () => {
      renderIt(baseItem({ seats: 2, pod: gone({ locality: 'Gomti Nagar' }) }), [], {}, {
        ticket: {},
        payment: { total: 400, coupon_discount: 50, coins_redeemed: 20 },
      });
      const payment = await screen.findByTestId('ph-payment');
      expect(payment).toHaveTextContent(/Discount.*50/);
      expect(payment).toHaveTextContent('Coins used20');
      expect(payment).toHaveTextContent(/Paid.*400/);
      const stars = within(screen.getByTestId('ph-rate')).getAllByRole('link');
      expect(stars).toHaveLength(5);
      expect(stars[4]).toHaveAccessibleName('Rate 5 out of 5');
      expect(stars[4]).toHaveAttribute('href', '/pod/pod-doc-1/feedback');
      expect(screen.getByTestId('ph-photos')).toHaveAttribute('href', '/pod/pod-doc-1/media');
      await waitFor(() => expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/Green Hall, Gomti Nagar · 2 seats/));
      // The payment card says the money, so the line does not.
      expect(screen.getByTestId('ph-summary-date')).not.toHaveTextContent('Paid pod');
      expect(screen.queryByTestId('ph-ticket-stub')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('ph-backout-terms')).toHaveLength(1);
    });

    it('leaves out the discount and coins lines when neither was used', async () => {
      renderIt(baseItem({ pod: gone() }), [], {}, { payment: {} });
      const payment = await screen.findByTestId('ph-payment');
      expect(payment).not.toHaveTextContent('Discount');
      expect(payment).not.toHaveTextContent('Coins used');
    });

    it('says the price in the line when no payment was recorded', () => {
      renderIt(baseItem({ payment_id: null, pod: gone() }));
      expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/Paid pod/);
      expect(screen.queryByTestId('ph-payment')).not.toBeInTheDocument();
      expect(screen.queryByTestId('ph-summary-price')).not.toBeInTheDocument();
    });

    it('keeps only the refund status of a backout, with no way out offered', () => {
      renderIt(
        baseItem({
          status: 'BACKED_OUT',
          pod: gone(),
          participation: participationWith({ status: 'SPOT_FILLED', refund_status: 'PROCESSED' }),
        }),
      );
      expect(screen.getByTestId('ph-refund')).toBeInTheDocument();
      expect(screen.queryByText('Can’t make it?')).not.toBeInTheDocument();
      expect(screen.queryByTestId('ph-rate')).not.toBeInTheDocument();
    });
  });
});
