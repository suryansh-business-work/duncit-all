import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { VENUE_PRICING, pricingWithPart, type VenuePricingData } from '@duncit/availability-calendar';
import FeesPage from './FeesPage';
import PriceRulesPage from './PriceRulesPage';
import { MY_VENUES } from '../register-venue-page/queries';
import { MY_VENUES_OFFERS } from './booking-offers/queries';
import { shapeOf } from '../../__tests__/doc-shape';
import { renderWithProviders } from '../../__tests__/render';
import { recordNotices } from '../../__tests__/groupC-notices';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../__tests__/groupC-link';

let notices: ReturnType<typeof recordNotices>;
beforeEach(() => {
  globalThis.localStorage.clear();
  notices = recordNotices();
});
afterEach(() => {
  notices.stop();
  cleanup();
});

const weekendRule = {
  __typename: 'PriceRule',
  type: 'WEEKDAY_SURCHARGE',
  label: 'Weekend',
  days: [5, 6],
  dates: [],
  from: null,
  to: null,
  mode: 'PERCENT',
  value: 10,
};

const savedPricing = {
  __typename: 'VenuePricing',
  model: 'PER_PAX',
  configured: true,
  base_rate: 300,
  min_pax: 1,
  max_pax: 0,
  min_hours: 1,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules: [weekendRule],
  deposit: 100,
  cleaning_fee: 50,
  pet_fee: 25,
  gst_enabled: false,
  blocked_dates: ['2026-12-20'],
};

const pricingData = (over: Record<string, unknown> = {}) =>
  shapeOf(VENUE_PRICING, { venuePricing: { ...savedPricing, ...over } });

const shapedVenues = shapeOf(MY_VENUES, {
  // GST left to follow Finance's default, Duncit's commission on top — the venue's own pricing switches.
  myVenues: [
    {
      __typename: 'Venue',
      id: 'v1',
      status: 'APPROVED',
      venue_name: 'Cafe Mocha',
      venue_gst_inclusive: null,
      venue_commission_inclusive: false,
    },
  ],
}) as { myVenues: Record<string, unknown>[] };
// shapeOf leaves __typename out; the server's answer carries it, and the cache
// needs it to fold the pricing switches' saved Venue back into this one read.
const venues = { myVenues: shapedVenues.myVenues.map((venue) => ({ ...venue, __typename: 'Venue' })) };

/** The venue's booking offers and minimum spend, as Fees & Minimum Spend reads them. */
const venueOffers = shapeOf(MY_VENUES_OFFERS, {
  myVenues: [
    {
      __typename: 'Venue',
      id: 'v1',
      offer_min_guests: 8,
      offer_response_hours: 24,
      settings: {
        __typename: 'VenueSettings',
        offers: {
          __typename: 'VenueOfferSettings',
          min_guests: 0,
          response_hours: 0,
          min_business: [{ __typename: 'VenueMinBusiness', model: 'PER_GUEST', amount: 200 }],
          min_spend: 3000,
          free_booking: false,
        },
      },
    },
  ],
});

const switchDefaults = {
  venuePricingInclusionDefaults: { __typename: 'VenuePricingInclusionDefaults', gst_inclusive: true, commission_inclusive: true },
};

const mount = (ui: React.ReactElement, answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = []) =>
  renderWithProviders(ui, {
    route: '/venues/fees',
    link: scriptedLink(
      {
        MyVenues: venues,
        MyVenuesOffers: venueOffers,
        VenuePricingInclusionDefaults: switchDefaults,
        VenuePricingModule: pricingData(),
        UpdateVenuePricing: { updateVenuePricing: { ...savedPricing } },
        ...answers,
      },
      sent,
    ),
  });

/** Types into a fee field and waits for the form to notice it is dirty (Save is disabled until it does). */
const edit = async (label: string, value: string, testId = 'venue-pricing-fees-save') => {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
  await waitFor(() => expect(screen.getByTestId(testId).hasAttribute('disabled')).toBe(false));
};

const writes = (sent: SentOperation[]) => sent.filter((op) => op.name === 'UpdateVenuePricing');

describe('pricingWithPart', () => {
  const values = {
    model: 'PER_PAX',
    base_rate: 300,
    min_pax: 1,
    max_pax: 0,
    min_hours: 1,
    max_hours: 0,
    booking_increment_minutes: 60,
    slots: [],
    custom_hours: false,
    operating_hours: [],
    price_rules: [],
    deposit: 1,
    cleaning_fee: 2,
    pet_fee: 3,
    gst_enabled: true,
    blocked_dates: [],
  } as const;
  const pricing = savedPricing as unknown as VenuePricingData;

  it('replaces only the fee fields on a fees save, sending the saved rules back unchanged', () => {
    const input = pricingWithPart('fees', pricing, values as never);
    expect(input).toMatchObject({ deposit: 1, cleaning_fee: 2, pet_fee: 3, gst_enabled: true });
    expect(input).not.toHaveProperty('min_spend');
    expect(input.price_rules).toEqual([
      { type: 'WEEKDAY_SURCHARGE', label: 'Weekend', mode: 'PERCENT', value: 10, days: [5, 6], dates: [], from: null, to: null },
    ]);
    expect(input.blocked_dates).toEqual(['2026-12-20']);
  });

  it('replaces only the rules on a rules save, keeping the saved fees', () => {
    const input = pricingWithPart('rules', pricing, values as never);
    expect(input.price_rules).toEqual([]);
    expect(input).toMatchObject({ deposit: 100, cleaning_fee: 50, pet_fee: 25, gst_enabled: false });
  });
});

describe('Fees & Minimum Spend page — booking offers & minimum spend', () => {
  const offersSaved = { updateVenueSettings: { __typename: 'Venue', id: 'v1', offer_min_guests: 8, offer_response_hours: 24 } };

  it('shows the booking offers above the fees, with the stored minimum spend and what is in effect', async () => {
    mount(<FeesPage />);
    expect(await screen.findByRole('heading', { name: 'Booking offers & minimum spend' })).toBeTruthy();
    expect((screen.getByLabelText('Minimum spend per booking (₹)') as HTMLInputElement).value).toBe('3000');
    expect(screen.getByText('0 uses Duncit’s default. In effect now: 8 guests.')).toBeTruthy();
    expect(await screen.findByTestId('venue-pricing-fees')).toBeTruthy();
    // The fees form no longer asks for a minimum spend of its own.
    expect(screen.getAllByLabelText(/Minimum spend/)).toHaveLength(1);
  });

  it('saves the offers and minimum spend alone — the fees are not touched — and says so', async () => {
    const sent: SentOperation[] = [];
    mount(<FeesPage />, { UpdateVenueOfferSettings: offersSaved }, sent);
    fireEvent.change(await screen.findByLabelText('Minimum spend per booking (₹)'), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save booking offers' }));

    await waitFor(() => expect(notices.notices.map((n) => n.message)).toContain('Booking offers saved.'));
    expect(sent.find((op) => op.name === 'UpdateVenueOfferSettings')?.variables).toEqual({
      venue_doc_id: 'v1',
      input: { offers: { min_guests: 0, response_hours: 0, min_business: [{ model: 'PER_GUEST', amount: 200 }], min_spend: 5000, free_booking: false } },
    });
    expect(writes(sent)).toHaveLength(0);
    await waitFor(() => expect(sent.filter((op) => op.name === 'MyVenuesOffers').length).toBeGreaterThan(1));
  });

  it('says the booking offers could not be loaded when that read fails', async () => {
    mount(<FeesPage />, { MyVenuesOffers: new Error('Offers are down') });
    expect(await screen.findByTestId('booking-offers-load-failed')).toBeTruthy();
    expect(screen.getByText('Offers are down')).toBeTruthy();
  });
});

describe('Fees & Minimum Spend page — venue offer pricing', () => {
  const followBox = (key: string) => {
    const input = screen.getByTestId(`venue-pricing-inclusion-${key}-follow`).querySelector('input');
    if (!input) throw new Error(`no follow box for ${key}`);
    return input;
  };

  it('shows the venue’s own switches after the fees, a switch it never set following Duncit’s default', async () => {
    mount(<FeesPage />);
    const form = await screen.findByTestId('venue-pricing-inclusion');
    expect(followBox('venue_gst_inclusive').checked).toBe(true);
    expect(followBox('venue_commission_inclusive').checked).toBe(false);
    // Each switch says what following means today: Finance's default puts both inside the price.
    expect(screen.getAllByText('Follow Duncit’s default (included)')).toHaveLength(2);
    // In a card of its own, after the fees.
    expect(screen.getByTestId('venue-pricing-inclusion-card').contains(form)).toBe(true);
    const fees = await screen.findByTestId('venue-pricing-fees');
    expect(fees.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('saves the switches for the picked venue alone — no fee or offer write — and says so', async () => {
    const sent: SentOperation[] = [];
    mount(
      <FeesPage />,
      {
        SetVenuePricingInclusion: {
          setVenuePricingInclusion: { __typename: 'Venue', id: 'v1', venue_gst_inclusive: false, venue_commission_inclusive: false },
        },
      },
      sent,
    );
    await screen.findByTestId('venue-pricing-inclusion');
    fireEvent.click(followBox('venue_gst_inclusive'));
    fireEvent.click(screen.getByRole('switch', { name: 'Venue GST included in the price' }));
    const save = screen.getByTestId('venue-pricing-inclusion-save');
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);

    await waitFor(() => expect(notices.notices.map((n) => n.message)).toContain('Pricing settings saved'));
    expect(sent.find((op) => op.name === 'SetVenuePricingInclusion')?.variables).toEqual({
      venue_doc_id: 'v1',
      input: { venue_gst_inclusive: false, venue_commission_inclusive: false },
    });
    expect(writes(sent)).toHaveLength(0);
    expect(sent.some((op) => op.name === 'UpdateVenueOfferSettings')).toBe(false);
    // The answer is the Venue, so the switches now read as saved: nothing left to save.
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(true));
  });

  it('reads the switches from the page’s one venue read, with no second myVenues query', async () => {
    const sent: SentOperation[] = [];
    mount(<FeesPage />, {}, sent);
    await screen.findByTestId('venue-pricing-inclusion');
    expect(sent.filter((op) => op.name.startsWith('MyVenues')).map((op) => op.name)).not.toContain('MyVenuesPricingInclusion');
  });

  it('says the switches could not be loaded when Finance’s defaults cannot be read', async () => {
    mount(<FeesPage />, { VenuePricingInclusionDefaults: new Error('Defaults are down') });
    expect(await screen.findByText('Could not load the pricing settings. Please try again.')).toBeTruthy();
    expect(screen.queryByTestId('venue-pricing-inclusion')).toBeNull();
  });
});

describe('Fees & Minimum Spend page', () => {
  it('saves the changed fee and sends the saved price rules back untouched', async () => {
    const sent: SentOperation[] = [];
    mount(<FeesPage />, {}, sent);
    const save = await screen.findByTestId('venue-pricing-fees-save');
    expect(save.hasAttribute('disabled')).toBe(true);

    await edit('Refundable deposit', '750');
    fireEvent.click(screen.getByTestId('pricing-gst'));
    fireEvent.click(save);

    await waitFor(() => expect(notices.notices.map((n) => n.message)).toContain('Saved.'));
    expect(writes(sent)).toHaveLength(1);
    const { venue_id, input } = writes(sent)[0].variables as { venue_id: string; input: Record<string, unknown> };
    expect(venue_id).toBe('v1');
    expect(input).toMatchObject({ deposit: 750, cleaning_fee: 50, pet_fee: 25, gst_enabled: true });
    expect(input).not.toHaveProperty('min_spend');
    expect(input.price_rules).toEqual([
      { type: 'WEEKDAY_SURCHARGE', label: 'Weekend', mode: 'PERCENT', value: 10, days: [5, 6], dates: [], from: null, to: null },
    ]);
  });

  it('stops a negative fee before it is sent and says why', async () => {
    const sent: SentOperation[] = [];
    mount(<FeesPage />, {}, sent);
    await edit('Cleaning fee', '-5');
    fireEvent.click(screen.getByTestId('venue-pricing-fees-save'));
    expect(await screen.findByText('Cannot be negative')).toBeTruthy();
    expect(writes(sent)).toHaveLength(0);
  });

  it('shows the server message when the save is refused', async () => {
    mount(<FeesPage />, { UpdateVenuePricing: new Error('Pricing is locked') });
    await edit('Cleaning fee', '60');
    fireEvent.click(screen.getByTestId('venue-pricing-fees-save'));
    expect(await screen.findByText('Pricing is locked')).toBeTruthy();
    expect(notices.notices).toHaveLength(0);
  });

  it('falls back to its own words when the server gives no message', async () => {
    mount(<FeesPage />, { UpdateVenuePricing: new Error('') });
    await edit('Cleaning fee', '60');
    fireEvent.click(screen.getByTestId('venue-pricing-fees-save'));
    expect(await screen.findByText('Could not save. Try again.')).toBeTruthy();
  });

  it('shows a spinner while the pricing loads', async () => {
    mount(<FeesPage />, { VenuePricingModule: STAY_PENDING });
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    expect(screen.queryByTestId('venue-pricing-fees')).toBeNull();
  });

  it('says the venue could not be loaded when the pricing read fails', async () => {
    mount(<FeesPage />, { VenuePricingModule: new Error('down') });
    expect(await screen.findByText('Could not load this venue. Try again.')).toBeTruthy();
  });
});

describe('Price Rules page', () => {
  it('lists the saved rule and saves a removal with the saved fees untouched', async () => {
    const sent: SentOperation[] = [];
    mount(<PriceRulesPage />, {}, sent);
    expect(await screen.findByTestId('pricing-rule-0')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove rule 1' }));
    fireEvent.click(screen.getByTestId('venue-pricing-rules-save'));

    await waitFor(() => expect(writes(sent)).toHaveLength(1));
    const { input } = writes(sent)[0].variables as { input: Record<string, unknown> };
    expect(input.price_rules).toEqual([]);
    expect(input).toMatchObject({ deposit: 100, cleaning_fee: 50, pet_fee: 25 });
  });

  it('points at a new weekday rule that names no day and sends nothing', async () => {
    const sent: SentOperation[] = [];
    mount(<PriceRulesPage />, {}, sent);
    await screen.findByTestId('pricing-rule-0');
    fireEvent.click(screen.getByTestId('pricing-rule-add'));
    fireEvent.click(screen.getByTestId('venue-pricing-rules-save'));
    expect(await screen.findByText('Pick at least one day')).toBeTruthy();
    expect(writes(sent)).toHaveLength(0);
  });
});
