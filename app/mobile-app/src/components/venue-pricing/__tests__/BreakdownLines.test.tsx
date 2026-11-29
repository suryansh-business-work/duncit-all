import { screen, within } from '@testing-library/react-native';

import { BreakdownLines, type BreakdownView } from '@/components/venue-pricing/BreakdownLines';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * A ₹1,000 booking with a ₹50 cleaning fee, 18% GST and a 10% Duncit
 * commission, priced the three ways the venue-offer pricing switches allow.
 */
const breakdown = (over: Partial<BreakdownView>): BreakdownView => ({
  model: 'FLAT',
  rate: 950,
  pax: 0,
  hours: 2,
  base: 950,
  rules: [],
  cleaning_fee: 50,
  pet_fee: 0,
  gst_pct: 18,
  taxes: 180,
  platform_fee_pct: 10,
  platform_fee: 100,
  venue_payout: 1180,
  total: 1280,
  deposit: 0,
  gst_inclusive: false,
  commission_inclusive: false,
  ...over,
});

function row(id: string) {
  return screen.getByTestId(`lines-${id}`);
}

function expectRow(id: string, label: string, amount: string) {
  expect(within(row(id)).getByText(label)).toBeOnTheScreen();
  expect(within(row(id)).getByText(amount)).toBeOnTheScreen();
}

describe('BreakdownLines', () => {
  it('adds GST and Duncit’s fee on top for a quote frozen before the switches (absent = on top)', () => {
    const old = breakdown({});
    delete old.gst_inclusive;
    delete old.commission_inclusive;
    renderWithProviders(<BreakdownLines breakdown={old} testID="lines" />);
    expectRow('cleaning', 'Cleaning fee', '₹50.00');
    expectRow('gst', 'GST', '₹180.00');
    expectRow('payout', 'Venue receives', '₹1,180.00');
    expectRow('fee', 'Duncit fee (added on top)', '₹100.00');
    expectRow('total', 'Host pays', '₹1,280.00');
    expect(screen.queryByTestId('lines-included')).toBeNull();
  });

  it('lists GST and the fee under the total when the price already holds both', () => {
    renderWithProviders(
      <BreakdownLines
        breakdown={breakdown({
          gst_inclusive: true,
          commission_inclusive: true,
          taxes: 137.29,
          venue_payout: 900,
          total: 1000,
        })}
        testID="lines"
      />,
    );
    // Nothing on top: no GST row, no fee row, and the venue's share is said once, under the total.
    expect(screen.queryByTestId('lines-gst')).toBeNull();
    expect(screen.queryByTestId('lines-fee')).toBeNull();
    expect(screen.queryByTestId('lines-payout')).toBeNull();
    expectRow('total', 'Host pays', '₹1,000.00');
    expect(within(row('included')).getByText('Already in the total')).toBeOnTheScreen();
    expectRow('included-taxes-included', 'GST (18%), included', '₹137.29');
    expectRow('included-duncit-fee-included', 'Duncit fee (10%), included', '₹100.00');
    expectRow('included-venue-receives', 'Venue receives', '₹900.00');
  });

  it('adds only Duncit’s fee on top when just the GST is inside the price', () => {
    renderWithProviders(
      <BreakdownLines
        breakdown={breakdown({
          gst_inclusive: true,
          taxes: 152.54,
          venue_payout: 1000,
          total: 1100,
        })}
        testID="lines"
      />,
    );
    expect(screen.queryByTestId('lines-gst')).toBeNull();
    expectRow('fee', 'Duncit fee (added on top)', '₹100.00');
    expectRow('total', 'Host pays', '₹1,100.00');
    expectRow('included-taxes-included', 'GST (18%), included', '₹152.54');
    expect(screen.queryByTestId('lines-included-duncit-fee-included')).toBeNull();
    expectRow('included-venue-receives', 'Venue receives', '₹1,000.00');
  });

  it('keeps the refundable deposit outside the total', () => {
    renderWithProviders(<BreakdownLines breakdown={breakdown({ deposit: 500 })} testID="lines" />);
    expectRow('deposit', 'Refundable deposit at the venue (not included)', '₹500.00');
    expectRow('total', 'Host pays', '₹1,280.00');
  });
});
