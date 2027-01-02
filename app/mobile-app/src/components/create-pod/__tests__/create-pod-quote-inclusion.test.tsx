import { screen, within } from '@testing-library/react-native';

import { VenueQuoteCard } from '@/components/create-pod/steps/VenueSlotStep/VenueQuoteCard';
import { VenuePricingModel } from '@/generated/graphql/graphql';
import type { HostVenueQuote } from '@/hooks/useOfferQuote';
import { renderWithProviders } from '@/utils/test-utils';

/**
 * A flat ₹1,000 offer under each position of the venue-offer pricing switches,
 * priced as the server freezes it (18% GST, 10% Duncit commission):
 * both inside → the pod pays 1,000; GST on top only → 1,162; both on top → 1,280.
 */
const quote = (over: Partial<HostVenueQuote>): HostVenueQuote => ({
  model: VenuePricingModel.Flat,
  rate: 1000,
  pax: 0,
  hours: 2,
  base: 1000,
  rules: [],
  cleaning_fee: 0,
  pet_fee: 0,
  quoted_price: 1000,
  gst_inclusive: true,
  commission_inclusive: true,
  gst_pct: 18,
  taxes: 137.29,
  platform_fee_pct: 10,
  platform_fee: 100,
  venue_payout: 900,
  total: 1000,
  deposit: 0,
  ...over,
});

function renderCard(priced: HostVenueQuote) {
  renderWithProviders(
    <VenueQuoteCard quote={priced} loading={false} error={null} currencySymbol="₹" />,
  );
}

/** One "already in the total" row: its label and its amount, each its own Text. */
function expectIncluded(id: string, label: string, amount: string) {
  const row = screen.getByTestId(`create-pod-venue-quote-included-${id}`);
  expect(within(row).getByText(label)).toBeOnTheScreen();
  expect(within(row).getByText(amount)).toBeOnTheScreen();
}

describe('VenueQuoteCard — GST and Duncit fee inside the price or on top', () => {
  it('lists both under the total when the price already includes them, with what the venue receives', () => {
    renderCard(quote({}));
    const card = screen.getByTestId('create-pod-venue-quote');
    // Nothing is added on top: the total is the offered price.
    expect(within(card).queryByText('GST (18%)')).toBeNull();
    expect(within(card).queryByText('Duncit fee (10%)')).toBeNull();
    // The venue price row and the total.
    expect(within(card).getAllByText('₹1,000.00')).toHaveLength(2);
    const included = screen.getByTestId('create-pod-venue-quote-included');
    expect(within(included).getByText('Already in the total')).toBeOnTheScreen();
    expectIncluded('taxes-included', 'GST (18%), included', '₹137.29');
    expectIncluded('duncit-fee-included', 'Duncit fee (10%), included', '₹100.00');
    expectIncluded('venue-receives', 'Venue receives', '₹900.00');
  });

  it('adds the GST on top and lists only the included fee when GST is on top', () => {
    renderCard(quote({ gst_inclusive: false, taxes: 162, venue_payout: 1062, total: 1162 }));
    expect(screen.getByText('GST (18%)')).toBeOnTheScreen();
    expect(screen.getByText('₹162.00')).toBeOnTheScreen();
    expect(screen.getByText('₹1,162.00')).toBeOnTheScreen();
    expect(screen.queryByTestId('create-pod-venue-quote-included-taxes-included')).toBeNull();
    expectIncluded('duncit-fee-included', 'Duncit fee (10%), included', '₹100.00');
    expectIncluded('venue-receives', 'Venue receives', '₹1,062.00');
  });

  it('keeps the old rows and no "already in the total" for a quote frozen with both on top', () => {
    renderCard(
      quote({
        gst_inclusive: false,
        commission_inclusive: false,
        taxes: 180,
        venue_payout: 1180,
        total: 1280,
      }),
    );
    expect(screen.getByText('GST (18%)')).toBeOnTheScreen();
    expect(screen.getByText('Duncit fee (10%)')).toBeOnTheScreen();
    expect(screen.getByText('₹1,280.00')).toBeOnTheScreen();
    expect(screen.queryByTestId('create-pod-venue-quote-included')).toBeNull();
    expect(screen.queryByText('Already in the total')).toBeNull();
  });

  it('says nothing about ticket money on a free pod, which sells no ticket', () => {
    renderWithProviders(
      <VenueQuoteCard quote={quote({})} loading={false} error={null} currencySymbol="₹" podFree />,
    );
    expect(screen.getByTestId('create-pod-venue-quote')).toBeOnTheScreen();
    expect(screen.queryByText(/from the ticket money at settlement/)).toBeNull();
  });

  it('says how the venue is paid on a pod that sells tickets', () => {
    renderCard(quote({}));
    expect(screen.getByText(/from the ticket money at settlement/)).toBeOnTheScreen();
  });
});
