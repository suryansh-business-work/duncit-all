import { describe, expect, it } from 'vitest';
import { BOOKING_TERMS_BUNDLE, bookingTermsCopy, createTranslator, flattenCatalogue } from '../src';

const { t } = createTranslator({ locale: 'en', fallback: flattenCatalogue(BOOKING_TERMS_BUNDLE) });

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
