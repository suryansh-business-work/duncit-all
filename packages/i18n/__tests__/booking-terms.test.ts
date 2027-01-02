import { describe, expect, it } from 'vitest';
import {
  BOOKING_TERMS_BUNDLE,
  MWEB_BUNDLE,
  bookingPrivacyCopy,
  bookingTermsCopy,
  createTranslator,
  flattenCatalogue,
  foodSellerCopy,
  grievanceContactCopy,
  payTotalNote,
  rentalRefundCopy,
} from '../src';

const { t } = createTranslator({
  locale: 'en',
  fallback: { ...flattenCatalogue(MWEB_BUNDLE), ...flattenCatalogue(BOOKING_TERMS_BUNDLE) },
});

const terms = {
  host_names: ['Asha', 'Ravi'],
  venue_name: 'Dek Cafe',
  venue_address: 'Hazratganj, Lucknow',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: 'help@example.test',
  support_phone: '',
  refund_days: 7,
  backout_deduction_pct: 15,
  min_paid_guests: 0,
  suppliers: [],
};
const spot = { price: '₹500', refund: '₹425', minimumCheckedAt: '' };
const textOf = (copy: ReturnType<typeof bookingTermsCopy>) =>
  Object.fromEntries(copy.rules.map((rule) => [rule.key, rule.text]));
const partiesOf = (copy: ReturnType<typeof bookingTermsCopy>) =>
  Object.fromEntries(copy.parties.map((party) => [party.field, party.value]));

describe('bookingTermsCopy', () => {
  it('says what comes back when plans change', () => {
    expect(textOf(bookingTermsCopy(t, terms, spot))).toEqual({
      cancelled: 'If the host, the venue or Duncit cancels, you get the full amount back within 7 days.',
      backoutFilled: 'If you back out and someone takes your spot, 15% is kept. For a ₹500 spot you get ₹425 back.',
      backoutUnfilled: 'If you back out and nobody takes your spot, you do not get a refund.',
    });
  });

  it('words one day, and no deduction, correctly', () => {
    const copy = textOf(bookingTermsCopy(t, { ...terms, refund_days: 1, backout_deduction_pct: 0 }, spot));
    expect(copy.cancelled).toMatch(/within 1 day\.$/);
    expect(copy.backoutFilled).toBe('If you back out and someone takes your spot, you get the full amount back.');
  });

  it('names the minimum, with its time when there is one', () => {
    const needed = { ...terms, min_paid_guests: 6 };
    expect(textOf(bookingTermsCopy(t, needed, spot)).minimum).toBe(
      'This pod needs 6 paid guests. With fewer, it is cancelled and you get the full amount back.',
    );
    expect(textOf(bookingTermsCopy(t, needed, { ...spot, minimumCheckedAt: '2 Jan, 5 PM' })).minimum).toContain(
      '6 paid guests by 2 Jan, 5 PM',
    );
  });

  it('names who the guest deals with and leaves out what is blank', () => {
    expect(partiesOf(bookingTermsCopy(t, terms, spot))).toEqual({
      host: 'Asha, Ravi',
      venue: 'Dek Cafe, Hazratganj, Lucknow',
      bookedThrough: 'Duncit Co',
      contact: 'help@example.test',
    });
  });

  it('names each supplier of an order with no spot, and gives no back-out rules', () => {
    const copy = bookingTermsCopy(
      t,
      {
        ...terms,
        host_names: [],
        venue_name: '',
        venue_address: '',
        suppliers: [
          { brand_id: 'a', brand_name: 'Mugs', legal_name: 'Mugs LLP', address: '1 Road, Pune', gstin: 'GST1' },
          { brand_id: 'b', brand_name: 'Tees', legal_name: '', address: '', gstin: '' },
        ],
      },
      null,
    );
    expect(copy.rules).toEqual([]);
    expect(partiesOf(copy)).toMatchObject({ 'supplier-a': 'Mugs LLP, 1 Road, Pune, GSTIN GST1', 'supplier-b': 'Tees' });
    expect(copy.parties[0].label).toBe('Products from Mugs');
  });
});

const byKey = (rules: readonly { key: string; text: string }[]) =>
  Object.fromEntries(rules.map((rule) => [rule.key, rule.text]));

describe('grievanceContactCopy', () => {
  it('reads the officer in order and leaves out what is blank', () => {
    expect(grievanceContactCopy(t, { name: 'Officer A', designation: ' ', email: 'o@example.test', phone: null })).toEqual({
      label: 'Grievance Officer',
      value: 'Officer A, o@example.test',
      raise: 'Raise a grievance',
    });
  });

  it('says nothing while no officer is named', () => {
    expect(grievanceContactCopy(t, undefined)).toBeNull();
    expect(grievanceContactCopy(t, { name: '', email: '' })).toBeNull();
  });
});

describe('payTotalNote', () => {
  it('says whether GST is inside the amount on the button', () => {
    expect(payTotalNote(t, true)).toMatch(/It includes GST\.$/);
    expect(payTotalNote(t, false)).toMatch(/No GST is charged\.$/);
  });
});

describe('bookingPrivacyCopy', () => {
  it('says what the booking details are used for, beside the policy link', () => {
    expect(bookingPrivacyCopy(t)).toEqual({
      text: 'We use your contact and billing details for this booking, its ticket, its updates and its invoice.',
      link: 'Read the privacy policy',
    });
  });
});

describe('rentalRefundCopy', () => {
  it('follows the rent rule of a paid spot, including a spot nobody takes', () => {
    const back = byKey(rentalRefundCopy(t, { rentRefundable: true, paidSpot: true }).rules);
    expect(back.left).toBe('If you back out of all your spots and they are taken, you get the rent and any deposit back.');
    expect(back.cancelled).toBe('If the pod is cancelled, you get the rent and any deposit back.');
    expect(back.unfilled).toMatch(/the rent is not refunded\.$/);
    expect(byKey(rentalRefundCopy(t, { rentRefundable: false, paidSpot: true }).rules).left).toMatch(
      /any deposit back but not the rent\.$/,
    );
  });

  it('words a free spot, which nobody has to take', () => {
    const back = byKey(rentalRefundCopy(t, { rentRefundable: true, paidSpot: false }).rules);
    expect(back.left).toBe('If you give up your spot, you get the rent and any deposit back.');
    expect(back.unfilled).toBeUndefined();
    expect(byKey(rentalRefundCopy(t, { rentRefundable: false, paidSpot: false }).rules).left).toBe(
      'If you give up your spot, you get any deposit back but not the rent.',
    );
  });
});

const seller = {
  venue_name: 'Dek Cafe',
  venue_address: '1 Mall Road, Lucknow',
  venue_gstin: '09AAAAA0000A1Z5',
  venue_fssai: '12345678901234',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: '',
  support_phone: '',
};

describe('foodSellerCopy', () => {
  it('names the venue with its GST and FSSAI numbers, and who the order goes through', () => {
    const copy = foodSellerCopy(t, seller, true);
    expect(Object.fromEntries(copy.parties.map((party) => [party.field, party.value]))).toEqual({
      seller: 'Dek Cafe, 1 Mall Road, Lucknow, GSTIN 09AAAAA0000A1Z5, FSSAI Lic. No. 12345678901234',
      bookedThrough: 'Duncit Co',
    });
    expect(byKey(copy.rules).noCancel).toBe('You cannot cancel an order once you have paid.');
    expect(byKey(copy.rules).noGst).toBeUndefined();
  });

  it('keeps the refund and privacy lines before the seller loads, and says when no GST is charged', () => {
    const copy = foodSellerCopy(t, undefined, false);
    expect(copy.parties).toEqual([]);
    expect(byKey(copy.rules).noGst).toBe('No GST is charged on this order.');
    expect(copy.privacy).toContain('name and mobile number');
  });

  it('leaves out the numbers a venue has not given', () => {
    const copy = foodSellerCopy(t, { ...seller, venue_gstin: '', venue_fssai: '' }, true);
    expect(copy.parties[0].value).toBe('Dek Cafe, 1 Mall Road, Lucknow');
  });
});
