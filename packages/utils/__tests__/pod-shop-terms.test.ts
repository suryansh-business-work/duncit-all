/**
 * The Pod Shop's returns, delivery and seller lines, worded the same on mWeb
 * and native from the server's `pod_shop_terms`.
 */
import { describe, expect, it } from 'vitest';

import { podShopDeliveryText, podShopDisclosureRows, podShopReturnText, podShopRowText } from '../src/pod-shop-terms';

const format = {
  t: (key: string, options?: { vars: Record<string, string | number> }) =>
    options ? `${key.replace('mweb.podShopTerms.', '')}(${Object.values(options.vars).join()})` : key.replace('mweb.podShopTerms.', ''),
  formatPrice: (amount: number) => `Rs${amount}`,
};

describe('podShopReturnText', () => {
  it('says one day, several days, or that it cannot be returned', () => {
    expect(podShopReturnText({ returnable: true, return_window_days: 1 }, format)).toBe('returnWithinOneDay');
    expect(podShopReturnText({ returnable: true, return_window_days: 7 }, format)).toBe('returnWithinDays(7)');
    expect(podShopReturnText({ returnable: false, return_window_days: 7 }, format)).toBe('notReturnable');
    expect(podShopReturnText({ returnable: true, return_window_days: null }, format)).toBe('notReturnable');
  });
});

describe('podShopDeliveryText', () => {
  it('says to collect a product that is not courier-delivered', () => {
    expect(podShopDeliveryText({ ships: false, delivery_fee: 40 }, format)).toBe('collect');
  });

  it('says free when the fee or the free-delivery minimum is zero', () => {
    expect(podShopDeliveryText({ ships: true, delivery_fee: 0, free_delivery_above: 500 }, format)).toBe('freeDelivery');
    expect(podShopDeliveryText({ ships: true, free_delivery_above: 0 }, format)).toBe('freeDelivery');
  });

  it('gives the fee and the free-delivery offer, either alone or together', () => {
    expect(podShopDeliveryText({ ships: true, delivery_fee: 40 }, format)).toBe('deliveryFee(Rs40)');
    expect(podShopDeliveryText({ ships: true, free_delivery_above: 500 }, format)).toBe('freeFrom(Rs500)');
    expect(podShopDeliveryText({ ships: true, delivery_fee: 40, free_delivery_above: 500 }, format)).toBe(
      'deliveryFee(Rs40) · freeFrom(Rs500)',
    );
  });

  it('is blank when nothing is on record, and the shop row says checkout instead', () => {
    const terms = { ships: true, returnable: false };
    expect(podShopDeliveryText(terms, format)).toBe('');
    expect(podShopRowText(terms, format)).toBe('notReturnable · atCheckout');
    expect(podShopRowText({ ...terms, delivery_fee: 40 }, format)).toBe('notReturnable · deliveryFee(Rs40)');
  });
});

describe('podShopDisclosureRows', () => {
  it('shows nothing when nothing is on record', () => {
    expect(podShopDisclosureRows(null, format)).toEqual([]);
    expect(podShopDisclosureRows(undefined, format)).toEqual([]);
    expect(
      podShopDisclosureRows({ seller: null, grievance_officer: null, country_of_origin: '  ', importer_details: '' }, format),
    ).toEqual([]);
  });

  it('adds the warranty and who pays return shipping after the origin', () => {
    const rows = podShopDisclosureRows(
      { country_of_origin: 'India', warranty_terms: ' 1 year on the motor ', return_shipping: 'The seller pays' },
      format,
    );
    expect(rows).toEqual([
      { key: 'countryOfOrigin', label: 'countryOfOrigin', value: 'India' },
      { key: 'warranty', label: 'warranty', value: '1 year on the motor' },
      { key: 'returnShipping', label: 'returnShipping', value: 'The seller pays' },
    ]);
  });

  it('lists only the fields somebody filled in, the officer on one line', () => {
    const rows = podShopDisclosureRows(
      {
        seller: { business_name: ' Acme Goods LLP ', address: '', gstin: '27ABCDE1234F1Z5', phone: '', email: 'care@acme.example', website: '' },
        country_of_origin: 'China',
        importer_details: 'Acme Imports',
        grievance_officer: { name: 'A Person', designation: '', email: 'g@x.com', phone: '9876543210', address: null },
      },
      format,
    );
    expect(rows).toEqual([
      { key: 'seller', label: 'seller', value: 'Acme Goods LLP' },
      { key: 'gstin', label: 'gstin', value: '27ABCDE1234F1Z5' },
      { key: 'email', label: 'email', value: 'care@acme.example' },
      { key: 'countryOfOrigin', label: 'countryOfOrigin', value: 'China' },
      { key: 'importer', label: 'importer', value: 'Acme Imports' },
      { key: 'grievanceOfficer', label: 'grievanceOfficer', value: 'A Person, g@x.com, 9876543210' },
    ]);
  });
});
