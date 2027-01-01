import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it } from 'vitest';
import HostShareCard, { MY_HOST_PAYOUTS } from '../HostShareCard';

const breakdown = (over: Record<string, unknown> = {}) => ({
  collected_total: 1000,
  venue_bill: 300,
  gst_pct: 18,
  gst_amount: 152.54,
  duncit_pct: 5,
  duncit_amount: 42.37,
  payout_pct: 35,
  payout_amount: 454.58,
  version: 1,
  share_amount: 0,
  commission_pct: 0,
  commission_amount: 0,
  ...over,
});

const mocks = [
  {
    request: { query: MY_HOST_PAYOUTS },
    result: {
      data: {
        myHostPayouts: [
          {
            id: 'v2-payout',
            pod_title: 'Waterfall Pod',
            status: 'PENDING',
            amount_requested: 454.58,
            approved_amount: null,
            created_at: '2026-06-01T10:00:00.000Z',
            breakdown: breakdown({
              version: 2,
              share_amount: 505.09,
              commission_pct: 10,
              commission_amount: 50.51,
              payout_amount: 454.58,
            }),
          },
          {
            id: 'v1-payout',
            pod_title: 'Legacy Pod',
            status: 'APPROVED',
            amount_requested: 400,
            approved_amount: 400,
            created_at: '2026-05-01T10:00:00.000Z',
            breakdown: breakdown(),
          },
        ],
        publicFinanceSettings: { currency_symbol: '₹' },
      },
    },
  },
];

const renderCard = (cardMocks: React.ComponentProps<typeof MockedProvider>['mocks']) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={cardMocks}>
      <HostShareCard />
    </MockedProvider>,
  );

describe('HostShareCard', () => {
  it('says so when no pod has been completed yet', async () => {
    renderCard([
      {
        request: { query: MY_HOST_PAYOUTS },
        result: { data: { myHostPayouts: [], publicFinanceSettings: null } },
      },
    ]);
    expect(screen.getByTestId('host-share-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('host-share-empty')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('shows why the payouts could not load', async () => {
    renderCard([{ request: { query: MY_HOST_PAYOUTS }, error: new Error('network down') }]);
    expect(await screen.findByTestId('host-share-error')).toHaveTextContent('network down');
    expect(screen.queryByTestId('host-share-empty')).not.toBeInTheDocument();
  });

  it('renders v2 payouts as your-amount − commission = payout', async () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
        <HostShareCard />
      </MockedProvider>,
    );
    expect(await screen.findByText('Waterfall Pod')).toBeInTheDocument();
    expect(screen.getByText('Your amount')).toBeInTheDocument();
    expect(screen.getByText('₹505.09')).toBeInTheDocument();
    expect(screen.getByText('− Commission (10%)')).toBeInTheDocument();
    // The payable amount is on the folded header and again under the lines.
    expect(screen.getAllByText('Payout')).toHaveLength(2);
    expect(screen.getAllByText('₹454.58').length).toBeGreaterThan(1);

    // Only the newest payout starts open; the older one unfolds on a tap.
    expect(screen.getByText('Legacy Pod')).toBeInTheDocument();
    expect(screen.queryByText('Venue bill')).not.toBeInTheDocument();
    const toggle = screen.getByTestId('host-share-row-v1-payout-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    // The v1 payout keeps the legacy venue-bill/GST lines.
    expect(screen.getByText('Venue bill')).toBeInTheDocument();
    expect(screen.getByText('GST (18%)')).toBeInTheDocument();
    expect(screen.getAllByText('Your Commission (35%)').length).toBeGreaterThan(1);
  });
});
