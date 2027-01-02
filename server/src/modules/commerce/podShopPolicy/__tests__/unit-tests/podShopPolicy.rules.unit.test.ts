import { effectiveReturnDays, freeDeliveryFrom, policyOut, unsetPolicy } from '../../podShopPolicy.rules';
import { cleanPolicy } from '../../podShopPolicy.service';
import { brandAddress, termsFrom } from '../../podShopTerms.service';

const policy = (over: Record<string, unknown> = {}) => ({ ...unsetPolicy(), ...over });

describe('effectiveReturnDays', () => {
  it('keeps the product window when the brand has set no returns rule', () => {
    expect(effectiveReturnDays(7, null)).toBe(7);
    expect(effectiveReturnDays(7, policy())).toBe(7);
    expect(effectiveReturnDays(undefined, undefined)).toBe(0);
    expect(effectiveReturnDays(-3, null)).toBe(0);
    expect(effectiveReturnDays('4.9', null)).toBe(4);
  });

  it('lets the brand rule replace the product window either way', () => {
    expect(effectiveReturnDays(7, policy({ returns_allowed: false }))).toBe(0);
    expect(effectiveReturnDays(0, policy({ returns_allowed: true, return_window_days: 10 }))).toBe(10);
    // Allowed with no window on record falls back to the product's.
    expect(effectiveReturnDays(5, policy({ returns_allowed: true }))).toBe(5);
  });
});

describe('freeDeliveryFrom', () => {
  it('uses the brand minimum when set, else the product threshold, else none', () => {
    expect(freeDeliveryFrom(999, policy({ free_delivery_min: 0 }))).toBe(0);
    expect(freeDeliveryFrom(999, policy())).toBe(999);
    expect(freeDeliveryFrom(null, null)).toBeNull();
    expect(freeDeliveryFrom(undefined, undefined)).toBeNull();
  });
});

describe('policyOut', () => {
  it('reads an older brand with no policy as entirely unset', () => {
    expect(policyOut(undefined)).toEqual(unsetPolicy());
    expect(policyOut({ delivery_fee: 0 })).toEqual(policy({ delivery_fee: 0 }));
  });
});

describe('cleanPolicy', () => {
  it('clears everything that was left out', () => {
    expect(cleanPolicy({})).toEqual(unsetPolicy());
  });

  it('keeps a window only when returns are allowed, and rounds money to paise', () => {
    expect(
      cleanPolicy({
        returns_allowed: true,
        return_window_days: 7,
        delivery_fee: 49.999,
        free_delivery_min: 499,
        commission_returned_on_refund: false,
        customer_care_phone: ' +91 98765 43210 ',
        customer_care_email: ' Care@Acme.Example ',
      })
    ).toEqual({
      returns_allowed: true,
      return_window_days: 7,
      delivery_fee: 50,
      free_delivery_min: 499,
      commission_returned_on_refund: false,
      customer_care_phone: '+91 98765 43210',
      customer_care_email: 'care@acme.example',
    });
    expect(cleanPolicy({ returns_allowed: false, return_window_days: 7 }).return_window_days).toBeNull();
  });

  it.each([
    [{ returns_allowed: true }, 'Return window must be 1–30 days'],
    [{ returns_allowed: true, return_window_days: 0 }, 'Return window must be 1–30 days'],
    [{ returns_allowed: true, return_window_days: 31 }, 'Return window must be 1–30 days'],
    [{ returns_allowed: true, return_window_days: 2.5 }, 'Return window must be 1–30 days'],
    [{ delivery_fee: -1 }, 'Enter a valid delivery fee'],
    [{ free_delivery_min: 2_000_000 }, 'Enter a valid free delivery minimum'],
    [{ delivery_fee: Number.NaN }, 'Enter a valid delivery fee'],
    [{ customer_care_phone: 'call us' }, 'Enter a valid phone number'],
    [{ customer_care_email: 'care@' }, 'Enter a valid email address'],
  ])('refuses %o', (input, message) => {
    expect(() => cleanPolicy(input)).toThrow(message);
  });
});

describe('brandAddress', () => {
  it('is one line, and blank without a street address', () => {
    expect(brandAddress({ address_line1: '1 Mill Road', city: 'Pune', state: 'MH', postal_code: '411001', country: 'India' })).toBe(
      '1 Mill Road, Pune, MH, 411001, India'
    );
    expect(brandAddress({ city: 'Pune', country: 'India' })).toBe('');
  });
});

describe('termsFrom', () => {
  it('shows no delivery charge or offer for a product that is not courier-delivered', () => {
    const terms = termsFrom(
      { delivery_target: 'HOST', return_window_days: 0, free_delivery_above: 100 },
      policy({ delivery_fee: 40, free_delivery_min: 200 })
    );
    expect(terms).toMatchObject({ brand_id: '', returnable: false, ships: false, delivery_fee: null, free_delivery_above: null });
  });

  it('applies the brand rule to a courier-delivered product', () => {
    const terms = termsFrom(
      { brand_id: 'b1', delivery_target: 'SHIPROCKET', return_window_days: 3, free_delivery_above: 100, country_of_origin: ' India ' },
      policy({ returns_allowed: true, return_window_days: 10, delivery_fee: 40 })
    );
    expect(terms).toEqual({
      brand_id: 'b1',
      returnable: true,
      return_window_days: 10,
      ships: true,
      delivery_fee: 40,
      free_delivery_above: 100,
      country_of_origin: 'India',
      importer_details: '',
      warranty_terms: '',
      return_shipping: '',
    });
  });

  it('states the warranty, and who pays return shipping only for a product that can be returned', () => {
    const facts = { warranty_terms: ' 1 year ', return_shipping: ' The seller pays ' };
    expect(termsFrom({ ...facts, return_window_days: 7 }, null)).toMatchObject({
      warranty_terms: '1 year',
      return_shipping: 'The seller pays',
    });
    expect(termsFrom({ ...facts, return_window_days: 0 }, null)).toMatchObject({ warranty_terms: '1 year', return_shipping: '' });
  });
});
