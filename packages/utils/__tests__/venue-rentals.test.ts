import { describe, expect, it } from 'vitest';
import {
  ADMIN_RENTAL_ITEMS_QUERY,
  MARK_RENTAL_BOOKING_MUTATION,
  MY_RENTED_ITEMS_PATH,
  OWNER_RENTAL_ITEMS_QUERY,
  RENTAL_ITEMS_CONFIG_QUERY,
  RENTABLE_PODS_QUERY,
  SET_VENUE_RENTAL_DEPOSIT_GST_MUTATION,
  UPDATE_VENUE_RENTALS_MUTATION,
  PAYMENT_RENTAL_LINE_FIELDS,
  emptyRentalCategory,
  emptyRentalItem,
  isRentalListEditable,
  paymentRentalSummary,
  rentalCategoryLabels,
  rentalDepositRefund,
  rentalHandBack,
  rentalItemsToValues,
  toVenueRentalsInput,
  POD_RENTALS_QUERY,
  canMarkRental,
  podRentalList,
  checkoutRentalLines,
  rentalClosedKey,
  rentalMaxQuantity,
  rentalMoney,
  rentalLineCopy,
  rentalLinePrice,
  rentalRefundKey,
  rentalSelectionTotals,
  rentalSelections,
  rentalStatusKey,
  rentalUnitKey,
  type PodRentalItem,
} from '../src/venue-rentals';
import { canSendRentalRefund, rentalRefundStateKey, rentalRefundStateOf, rentalRefundTone } from '../src/venue-rentals-refunds';

const racket: PodRentalItem = {
  id: 'racket',
  name: 'Racket',
  description: '',
  images: [],
  unit: 'SLOT',
  rate: 100,
  deposit: 300,
  available: 4,
  per_guest_limit: 2,
};
const projector: PodRentalItem = { ...racket, id: 'projector', name: 'Projector', unit: 'HOUR', rate: 250, deposit: 0 };

describe('rentalSelectionTotals', () => {
  it('charges a slot item once for the pod and an hour item for every hour, with deposits per unit', () => {
    const totals = rentalSelectionTotals([racket, projector], { racket: 2, projector: 1 }, 3);
    // 2 rackets × ₹100 + 1 projector × ₹250 × 3 hours; deposits 2 × ₹300.
    expect(totals).toEqual({ rent: 950, deposit: 600, total: 1550, count: 3 });
  });

  it('charges an hour item for at least one hour, as the server does', () => {
    expect(rentalSelectionTotals([projector], { projector: 1 }, 0).rent).toBe(250);
  });

  it('ignores zero, negative and unlisted picks', () => {
    const totals = rentalSelectionTotals([racket], { racket: 0, gone: 3 }, 2);
    expect(totals).toEqual({ rent: 0, deposit: 0, total: 0, count: 0 });
    expect(rentalSelectionTotals([racket], { racket: -1 }, 2).count).toBe(0);
  });
});

describe('rentalLinePrice', () => {
  const uno = { unit: 'HOUR' as const, rate: 50, deposit: 30 };

  it('prices an hour item as rate × hours × qty, with the deposit per unit kept apart', () => {
    expect(rentalLinePrice(uno, 1, 5)).toEqual({ units: 5, quantity: 1, rent: 250, deposit: 30 });
    expect(rentalLinePrice(uno, 2, 5)).toEqual({ units: 5, quantity: 2, rent: 500, deposit: 60 });
  });

  it('charges a slot item once whatever the pod length', () => {
    expect(rentalLinePrice({ ...uno, unit: 'SLOT' }, 2, 5)).toEqual({ units: 1, quantity: 2, rent: 100, deposit: 60 });
  });

  it('prices nothing for zero, negative or fractional-below-one quantities', () => {
    expect(rentalLinePrice(uno, 0, 5)).toEqual({ units: 5, quantity: 0, rent: 0, deposit: 0 });
    expect(rentalLinePrice(uno, -2, 5).rent).toBe(0);
    expect(rentalLinePrice(uno, 0.6, 5).quantity).toBe(0);
  });

  it('sums to the same total rentalSelectionTotals reports', () => {
    const item = { ...projector, deposit: 30, rate: 50 };
    const line = rentalLinePrice(item, 2, 5);
    expect(rentalSelectionTotals([item], { projector: 2 }, 5)).toEqual({
      rent: line.rent,
      deposit: line.deposit,
      total: 560,
      count: 2,
    });
  });
});

describe('rentalLineCopy', () => {
  // Echoes the key, the plural count and the vars, so each assertion pins what the surface asks the translator for.
  const t = (key: string, options?: { count?: number; vars?: Record<string, string | number> }) =>
    `${key}|${options?.count ?? '-'}|${JSON.stringify(options?.vars ?? {})}`;
  const catalogue = { hours: 5, currency_symbol: '₹' };
  const uno = { unit: 'HOUR' as const, rate: 50, deposit: 30 };
  const m = (amount: number) => rentalMoney('₹', amount);

  it('words an hour item with the hours as the plural count, and the deposit on its own line', () => {
    expect(rentalLineCopy(t, uno, 2, catalogue)).toEqual({
      rent: `venueRentals.guest.rentMathHour|5|${JSON.stringify({ rate: m(50), quantity: 2, amount: m(500) })}`,
      deposit: `venueRentals.guest.depositMath|-|${JSON.stringify({ rate: m(30), quantity: 2, amount: m(60) })}`,
    });
  });

  it('words a slot item without hours, and leaves out a deposit it does not take', () => {
    expect(rentalLineCopy(t, { ...uno, unit: 'SLOT', deposit: 0 }, 1, catalogue)).toEqual({
      rent: `venueRentals.guest.rentMathSlot|-|${JSON.stringify({ rate: m(50), quantity: 1, amount: m(50) })}`,
      deposit: null,
    });
  });

  it('says nothing for an item not picked', () => {
    expect(rentalLineCopy(t, uno, 0, catalogue)).toBeNull();
  });
});

describe('rentalMaxQuantity', () => {
  it('allows the per-guest limit for every seat on the booking', () => {
    expect(rentalMaxQuantity({ available: 10, per_guest_limit: 2 }, 3)).toBe(6);
  });

  it('never allows more than is left for the pod', () => {
    expect(rentalMaxQuantity({ available: 3, per_guest_limit: 2 }, 3)).toBe(3);
    expect(rentalMaxQuantity({ available: 0, per_guest_limit: 2 }, 1)).toBe(0);
  });

  it('counts a missing or fractional seat count as one whole seat at least', () => {
    expect(rentalMaxQuantity({ available: 10, per_guest_limit: 2 }, 0)).toBe(2);
    expect(rentalMaxQuantity({ available: 10, per_guest_limit: 2 }, 2.7)).toBe(4);
  });
});

describe('rentalMoney', () => {
  it('prints whole rupees without paise and keeps paise when a claim has them', () => {
    expect(rentalMoney('₹', 1500)).not.toContain('.');
    expect(rentalMoney('₹', 1500)).toContain('₹');
    expect(rentalMoney('₹', 99.5)).toContain('99.50');
  });
});

describe('rentalSelections', () => {
  it('sends only the items actually picked', () => {
    expect(rentalSelections({ racket: 2, projector: 0 })).toEqual([{ item_id: 'racket', quantity: 2 }]);
  });
});

describe('rentalClosedKey', () => {
  it('says nothing while renting is open', () => {
    expect(rentalClosedKey({ open: true, closed_reason: null }, 2)).toBeNull();
    expect(rentalClosedKey({ open: true, closed_reason: null }, 0, true)).toBeNull();
  });

  it('names why renting closed', () => {
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, 2)).toBe('venueRentals.guest.closedCutoff');
    expect(rentalClosedKey({ open: false, closed_reason: 'DISABLED' }, 2)).toBe('venueRentals.guest.closedDisabled');
    expect(rentalClosedKey({ open: false, closed_reason: 'NO_VENUE' }, 2)).toBe('venueRentals.guest.none');
  });

  it('reads a cut-off of 0 hours as the start, never as "0 hours before"', () => {
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, 0)).toBe('venueRentals.guest.closedAtStart');
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, 1)).toBe('venueRentals.guest.closedCutoff');
  });

  it('says nothing about a cut-off whose hours are not known yet', () => {
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, undefined)).toBeNull();
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, null, true)).toBeNull();
  });

  it('keeps only the cut-off on an expired pod — "right now" is about a pod still to come', () => {
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, 0, true)).toBe('venueRentals.guest.closedAtStart');
    expect(rentalClosedKey({ open: false, closed_reason: 'CUTOFF' }, 3, true)).toBe('venueRentals.guest.closedCutoff');
    expect(rentalClosedKey({ open: false, closed_reason: 'DISABLED' }, 3, true)).toBeNull();
    expect(rentalClosedKey({ open: false, closed_reason: 'NO_VENUE' }, 3, true)).toBeNull();
  });
});

describe('podRentalList', () => {
  const catalogue = {
    open: true,
    closed_reason: null,
    hours: 2,
    currency_symbol: '₹',
    venue_terms_html: '',
    items: [racket, projector],
  };
  const live = { picks: { racket: 2 }, seats: 1, joined: false, isExpired: false, cutoffHours: 4 };

  it('gives a pod still to come its pickable rows and the total of the picks', () => {
    const list = podRentalList(catalogue, live);
    expect(list.closedKey).toBeNull();
    expect(list.rows.map((row) => [row.item.id, row.quantity, row.max])).toEqual([
      ['racket', 2, 2],
      ['projector', 0, 2],
    ]);
    expect(list.rows.every((row) => !row.readOnly && !row.disabled && !row.isExpired)).toBe(true);
    expect(list.totals).toEqual({ rent: 200, deposit: 600, total: 800, count: 2 });
  });

  it('shows only the first rows of a preview, but totals every pick', () => {
    const list = podRentalList(catalogue, { ...live, picks: { projector: 1 }, limit: 1 });
    expect(list.rows.map((row) => row.item.id)).toEqual(['racket']);
    expect(list.totals.rent).toBe(500);
  });

  it('greys the rows of a viewer who already joined, and drops picks they can no longer pay for', () => {
    const closed = { ...catalogue, open: false, closed_reason: 'CUTOFF' as const };
    const list = podRentalList(closed, { ...live, joined: true });
    expect(list.rows.every((row) => row.disabled && row.quantity === 0)).toBe(true);
    expect(list.totals.count).toBe(0);
    // Their own note explains the rows.
    expect(list.closedKey).toBeNull();
  });

  it('is a listing once the pod is over, whatever the catalogue or the picks still say', () => {
    const list = podRentalList(catalogue, { ...live, isExpired: true });
    expect(list.rows.every((row) => row.readOnly && row.isExpired && row.quantity === 0)).toBe(true);
    expect(list.totals).toEqual({ rent: 0, deposit: 0, total: 0, count: 0 });
  });

  it('is read-only, with the cut-off named, once renting closed', () => {
    const closed = { ...catalogue, open: false, closed_reason: 'CUTOFF' as const };
    expect(podRentalList(closed, live).closedKey).toBe('venueRentals.guest.closedCutoff');
    expect(podRentalList(closed, { ...live, cutoffHours: 0 }).closedKey).toBe('venueRentals.guest.closedAtStart');
    expect(podRentalList(closed, live).rows.every((row) => row.readOnly && !row.isExpired)).toBe(true);
  });
});

describe('row rules and labels', () => {
  it('lets only an item still out be marked', () => {
    expect(canMarkRental({ status: 'BOOKED' })).toBe(true);
    expect(canMarkRental({ status: 'RETURNED' })).toBe(false);
  });

  it('reads every label from the venueRentals namespace', () => {
    expect(rentalStatusKey('DAMAGED')).toBe('venueRentals.status.DAMAGED');
    expect(rentalRefundKey('PAID')).toBe('venueRentals.refund.PAID');
    expect(rentalUnitKey('HOUR')).toBe('venueRentals.unit.HOUR');
  });

  it('reads an unknown value as the first of its kind rather than a missing key', () => {
    expect(rentalStatusKey('LOST')).toBe('venueRentals.status.BOOKED');
    expect(rentalRefundKey(null)).toBe('venueRentals.refund.NONE');
    expect(rentalUnitKey(undefined)).toBe('venueRentals.unit.SLOT');
  });

  it('keeps the member history at one path every surface links to', () => {
    expect(MY_RENTED_ITEMS_PATH).toBe('/rented-items');
  });

  it('asks the server for the catalogue and answers a mark with the whole row', () => {
    expect(POD_RENTALS_QUERY).toContain('podRentals(pod_id: $pod_id)');
    expect(MARK_RENTAL_BOOKING_MUTATION).toContain('venue_amount');
  });
});

describe('the venue rental list', () => {
  const stored = {
    id: 'v1',
    venue_name: 'Smash Arena',
    status: 'APPROVED',
    offers_rentals: true,
    rental_terms_html: '<p>Return by 9 pm</p>',
    rental_deposit_gst: true,
    rental_items: [
      {
        id: 'i1',
        name: 'Racket',
        description: 'Carbon',
        images: ['a.jpg'],
        unit: 'SLOT' as const,
        rate: 100,
        deposit: 300,
        stock: 6,
        per_guest_limit: 2,
        is_available: true,
        categories: [
          {
            super_category_id: 's1',
            category_id: 'c1',
            sub_category_id: 'b1',
            super_category_name: 'Sports',
            category_name: 'Racquet',
            sub_category_name: 'Badminton',
          },
        ],
      },
    ],
  };

  it('opens each item on its stored category rows, and an item saved without any on one empty row', () => {
    const values = rentalItemsToValues(stored);
    expect(values.items[0].categories).toEqual([
      { super_id: 's1', super_name: 'Sports', category_id: 'c1', category_name: 'Racquet', sub_id: 'b1', sub_name: 'Badminton' },
    ]);
    expect(rentalCategoryLabels(values.items[0].categories)).toEqual(['Sports › Racquet › Badminton']);
    const legacy = rentalItemsToValues({ ...stored, rental_items: [{ ...stored.rental_items[0], categories: [] }] });
    expect(legacy.items[0].categories).toEqual([emptyRentalCategory()]);
    // A row not yet picked down to its sub names nothing.
    expect(rentalCategoryLabels(legacy.items[0].categories)).toEqual([]);
  });

  it('opens a stored row with null ids and names as blanks, and an item read before categories as one empty row', () => {
    const blankRow = {
      super_category_id: null,
      category_id: null,
      sub_category_id: null,
      super_category_name: null as unknown as string,
      category_name: null as unknown as string,
      sub_category_name: null as unknown as string,
    };
    const [blank] = rentalItemsToValues({ ...stored, rental_items: [{ ...stored.rental_items[0], categories: [blankRow] }] }).items;
    expect(blank.categories).toEqual([emptyRentalCategory()]);
    const preCategories = { ...stored.rental_items[0], categories: undefined as unknown as [] };
    expect(rentalItemsToValues({ ...stored, rental_items: [preCategories] }).items[0].categories).toEqual([emptyRentalCategory()]);
  });

  it('opens the form on what is stored, without sharing the stored photo list', () => {
    const values = rentalItemsToValues(stored);
    expect(values.offers_rentals).toBe(true);
    expect(values.rental_terms_html).toBe('<p>Return by 9 pm</p>');
    // A venue read before terms existed opens with none.
    expect(rentalItemsToValues({ ...stored, rental_terms_html: undefined as unknown as string }).rental_terms_html).toBe('');
    expect(values.items[0]).toMatchObject({ id: 'i1', name: 'Racket', rate: 100 });
    values.items[0].images.push('b.jpg');
    expect(stored.rental_items[0].images).toEqual(['a.jpg']);
  });

  it('saves a kept item with its id and a new item without one, numbers as numbers and text trimmed', () => {
    const fresh = {
      ...emptyRentalItem(),
      name: '  Shoes ',
      rate: '80',
      deposit: '0',
      stock: '4',
      per_guest_limit: '1',
      categories: [{ ...emptyRentalCategory(), super_id: 's1', category_id: 'c1', sub_id: 'b2' }],
    };
    const input = toVenueRentalsInput({
      offers_rentals: true,
      rental_terms_html: '<p>Return by 9 pm</p>',
      items: [rentalItemsToValues(stored).items[0], fresh],
    });
    expect(input.rental_terms_html).toBe('<p>Return by 9 pm</p>');
    expect(input.rental_items[0]).toMatchObject({
      id: 'i1',
      rate: 100,
      categories: [{ super_category_id: 's1', category_id: 'c1', sub_category_id: 'b1' }],
    });
    expect(input.rental_items[1]).toEqual({
      name: 'Shoes',
      description: '',
      images: [],
      unit: 'SLOT',
      rate: 80,
      deposit: 0,
      stock: 4,
      per_guest_limit: 1,
      is_available: true,
      // Only the ids travel: the server re-reads the names from the category tree.
      categories: [{ super_category_id: 's1', category_id: 'c1', sub_category_id: 'b2' }],
    });
  });

  it('starts a new item available, per slot, one unit, no deposit and one category row to pick', () => {
    expect(emptyRentalItem()).toMatchObject({ id: null, unit: 'SLOT', stock: 1, deposit: 0, is_available: true });
    expect(emptyRentalItem().categories).toEqual([emptyRentalCategory()]);
  });

  it('lets only an approved venue edit its listing', () => {
    expect(isRentalListEditable({ status: 'APPROVED' })).toBe(true);
    expect(isRentalListEditable({ status: 'PENDING' })).toBe(false);
  });

  it('saves through the approved-venue edit and reads the owner and admin copies', () => {
    expect(UPDATE_VENUE_RENTALS_MUTATION).toContain('updateApprovedVenue');
    expect(OWNER_RENTAL_ITEMS_QUERY).toContain('myVenue(venue_id: $venue_id)');
    expect(ADMIN_RENTAL_ITEMS_QUERY).toContain('venue(venue_doc_id: $venue_id)');
    expect(RENTAL_ITEMS_CONFIG_QUERY).toContain('rental_item_limit');
    expect(RENTABLE_PODS_QUERY).toContain('rentablePods(limit: $limit)');
    expect(SET_VENUE_RENTAL_DEPOSIT_GST_MUTATION).toContain('setVenueRentalDepositGst');
  });
});

describe('checkoutRentalLines', () => {
  const catalogue = {
    open: true,
    closed_reason: null,
    hours: 2,
    currency_symbol: '₹',
    venue_terms_html: '',
    items: [racket, projector],
  };

  it('prices only the picks the venue still lists and sends them as selections', () => {
    const { totals, selections, lines } = checkoutRentalLines(catalogue, { racket: 1, gone: 4 });
    expect(totals).toEqual({ rent: 100, deposit: 300, total: 400, count: 1 });
    expect(selections).toEqual([{ item_id: 'racket', quantity: 1 }]);
    // The bill lists each picked item with its own rent and deposit; an unpicked one is left off.
    expect(lines).toEqual([{ id: 'racket', name: racket.name, quantity: 1, rent: 100, deposit: 300 }]);
  });

  it('carries nothing once renting closed, or before the catalogue loaded', () => {
    expect(checkoutRentalLines({ ...catalogue, open: false }, { racket: 1 }).selections).toEqual([]);
    expect(checkoutRentalLines({ ...catalogue, open: false }, { racket: 1 }).lines).toEqual([]);
    expect(checkoutRentalLines(null, { racket: 1 }).totals.total).toBe(0);
  });
});

describe('rentalDepositRefund', () => {
  it('refunds the deposit less the damage the venue claims, to the paisa', () => {
    expect(rentalDepositRefund(500, 0, true)).toBe(500);
    expect(rentalDepositRefund(500, 200, true)).toBe(300);
    expect(rentalDepositRefund(25.5, 0.25, true)).toBe(25.25);
    // The whole deposit kept for damage: nothing goes back.
    expect(rentalDepositRefund(500, 500, true)).toBe(0);
  });

  it('never refunds less than nothing, nor more than the deposit, whatever is typed', () => {
    expect(rentalDepositRefund(500, 900, true)).toBe(0);
    expect(rentalDepositRefund(500, -50, true)).toBe(500);
    expect(rentalDepositRefund(500, Number.NaN, true)).toBe(500);
    expect(rentalDepositRefund(500, Number.POSITIVE_INFINITY, true)).toBe(500);
    expect(rentalDepositRefund(-20, 0, true)).toBe(0);
  });

  it('refunds nothing when Finance made deposits non-refundable', () => {
    expect(rentalDepositRefund(500, 0, false)).toBe(0);
    expect(rentalDepositRefund(500, 100, false)).toBe(0);
  });

  it('keeps the deprecated rentalHandBack name working for older callers, with the same math', () => {
    expect(rentalHandBack).toBe(rentalDepositRefund);
  });
});

describe('rentalRefundStateOf', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    status: 'RETURNED',
    deposit_amount: 500,
    refund_due: 0,
    refund_status: 'NONE',
    ...over,
  });

  it('trusts the state a current server sends over the old fields', () => {
    expect(rentalRefundStateOf(row({ refund_state: 'REFUNDED', refund_status: 'DUE', refund_due: 300 }))).toBe('REFUNDED');
    expect(rentalRefundStateOf(row({ refund_state: 'PROCESSING', refund_status: 'DUE', refund_due: 300 }))).toBe('PROCESSING');
  });

  it('reads an older row with no state the way the server would, never as refunded', () => {
    // An item still out: its deposit comes back after return; with no deposit, nothing does.
    expect(rentalRefundStateOf(row({ status: 'BOOKED' }))).toBe('AWAITING_RETURN');
    expect(rentalRefundStateOf(row({ status: 'BOOKED', deposit_amount: 0 }))).toBe('NOT_ELIGIBLE');
    // Owed and not sent yet.
    expect(rentalRefundStateOf(row({ refund_status: 'DUE', refund_due: 300 }))).toBe('ELIGIBLE');
    // Hand-marked paid before Razorpay refunds: no gateway record vouches for it.
    expect(rentalRefundStateOf(row({ refund_status: 'PAID', refund_due: 300 }))).toBe('REQUIRES_REVIEW');
    // Carried by the pod cancellation's own refund.
    expect(rentalRefundStateOf(row({ status: 'CANCELLED', refund_status: 'IN_PAYMENT', refund_due: 800 }))).toBe('IN_PAYMENT');
    expect(rentalRefundStateOf(row())).toBe('NOT_ELIGIBLE');
  });

  it('falls back to the old fields when a server sends a state this build does not know', () => {
    expect(rentalRefundStateOf(row({ refund_state: 'SOMETHING_NEW', refund_status: 'DUE', refund_due: 50 }))).toBe('ELIGIBLE');
    expect(rentalRefundStateOf(row({ refund_state: null, status: 'BOOKED' }))).toBe('AWAITING_RETURN');
  });

  it('labels and colours a state from the venueRentals namespace, an unknown one as no refund', () => {
    expect(rentalRefundStateKey('REQUIRES_REVIEW')).toBe('venueRentals.refundState.REQUIRES_REVIEW');
    expect(rentalRefundTone('REFUNDED')).toBe('success');
    expect(rentalRefundTone('REQUIRES_REVIEW')).toBe('error');
    expect(rentalRefundStateKey('LOST')).toBe('venueRentals.refundState.NOT_ELIGIBLE');
    expect(rentalRefundTone(undefined)).toBe('neutral');
  });
});

describe('canSendRentalRefund', () => {
  it('lets Finance send only a refund waiting for review', () => {
    const base = { status: 'RETURNED', deposit_amount: 500, refund_due: 300, refund_status: 'DUE' };
    expect(canSendRentalRefund({ ...base, refund_state: 'REQUIRES_REVIEW' })).toBe(true);
    // A legacy hand-marked refund reads REQUIRES_REVIEW, so Finance can send it properly.
    expect(canSendRentalRefund({ ...base, refund_status: 'PAID' })).toBe(true);
    for (const state of ['ELIGIBLE', 'PROCESSING', 'REFUNDED', 'FAILED', 'IN_PAYMENT', 'NOT_ELIGIBLE']) {
      expect(canSendRentalRefund({ ...base, refund_state: state })).toBe(false);
    }
  });
});

describe('paymentRentalSummary', () => {
  it('lists a paid payment’s frozen lines in the bill’s shape', () => {
    expect(
      paymentRentalSummary([{ item_id: 'i1', name: 'UNO Cards', quantity: 2, rent: 84, deposit: 50 }])
    ).toEqual([{ id: 'i1', name: 'UNO Cards', quantity: 2, rent: 84, deposit: 50 }]);
  });

  it('reads a payment with no rentals, or none sent, as an empty list', () => {
    expect(paymentRentalSummary([])).toEqual([]);
    expect(paymentRentalSummary(undefined)).toEqual([]);
    expect(PAYMENT_RENTAL_LINE_FIELDS).toContain('rental_lines');
  });
});
