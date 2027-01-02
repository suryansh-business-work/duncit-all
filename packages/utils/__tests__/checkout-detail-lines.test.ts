import { describe, expect, it, vi } from 'vitest';
import {
  checkoutDetailLines,
  handOverPickedAddress,
  priceDetailLines,
} from '../src/checkout-detail-lines';

const t = (key: string) => key;
const contact = { name: 'Asha', email: 'asha@example.com', phone: '+91 9000000000' };
const loaded = { contactLoading: false, deliveryPhone: false };

describe('checkoutDetailLines', () => {
  it('writes the contact on one line and leaves the courier number off a pod booking', () => {
    const lines = checkoutDetailLines(contact, { delivery_phone: '9111111111' }, loaded, t);
    expect(lines.contact).toBe('Asha · asha@example.com · +91 9000000000');
  });

  it('adds the courier number for a delivery and skips what is blank', () => {
    const lines = checkoutDetailLines(
      { name: 'Asha', email: '', phone: '' },
      { delivery_phone: '9111111111' },
      { contactLoading: false, deliveryPhone: true },
      t,
    );
    expect(lines.contact).toBe('Asha · 9111111111');
  });

  it('says nothing about the contact while the account is loading', () => {
    const lines = checkoutDetailLines(contact, {}, { ...loaded, contactLoading: true }, t);
    expect(lines.contact).toBeUndefined();
  });

  it('shows the typed billing address, or that it follows the main one', () => {
    const typed = { line1: '12 Park Road', city: 'Lucknow', pincode: '226001' };
    const billing = (same_as_main: boolean) =>
      checkoutDetailLines(contact, { ...typed, same_as_main }, loaded, t).billing;
    expect(billing(false)).toBe('12 Park Road, Lucknow, 226001');
    expect(billing(true)).toBe('mweb.checkout.sameAsMain');
  });

  it('shows the GSTIN only once it is wanted and typed', () => {
    const gst = (has_gstin: boolean, gstin: string) =>
      checkoutDetailLines(contact, { has_gstin, gstin }, loaded, t).gst;
    expect(gst(true, '09ABCDE1234F1Z5')).toBe('09ABCDE1234F1Z5');
    expect(gst(true, '')).toBe('mweb.checkout.hasGstin');
    expect(gst(false, '09ABCDE1234F1Z5')).toBe('mweb.checkout.hasGstin');
  });
});

describe('priceDetailLines', () => {
  it('has nothing to open without tax, deductions or rounding', () => {
    expect(priceDetailLines([], 0, 0, t)).toBeNull();
  });

  it('names every line inside a taxed, discounted, rounded bill', () => {
    const lines = priceDetailLines([{ label: 'Coupon' }], 18, 1, t);
    expect(lines?.taxed).toBe(true);
    expect(lines?.inside).toBe(
      'mweb.checkout.subtotalExclGst, Coupon, mweb.checkout.gst, mweb.checkout.roundOff',
    );
  });

  it('leaves the tax lines out while no GST is charged', () => {
    expect(priceDetailLines([{ label: 'Coupon' }], 0, 0, t)?.inside).toBe('Coupon');
    expect(priceDetailLines([], 0, 1, t)?.inside).toBe('mweb.checkout.roundOff');
  });
});

describe('handOverPickedAddress', () => {
  it('hands an address over once, and again only when the pick changes', () => {
    const onPick = vi.fn();
    const handed = { current: '' };
    handOverPickedAddress(null, handed, onPick);
    handOverPickedAddress({ id: 'a' }, handed, onPick);
    handOverPickedAddress({ id: 'a' }, handed, onPick);
    handOverPickedAddress({ id: 'b' }, handed, onPick);
    expect(onPick.mock.calls).toEqual([[{ id: 'a' }], [{ id: 'b' }]]);
  });
});
