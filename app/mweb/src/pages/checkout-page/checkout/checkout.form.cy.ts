import { describe, expect, it } from 'vitest';
import {
  checkoutSchema,
  productCheckoutSchema,
  checkoutDefaults,
  toCheckoutContact,
  toCheckoutBilling,
  shouldPersistMainAddress,
} from './checkout.types';
import type { CheckoutForm } from '../queries';

const valid: CheckoutForm = {
  full_name: 'Jane Doe',
  email: ' jane@example.com ',
  phone_extension: '+91',
  phone_number: '9876543210',
  delivery_phone: '9876543210',
  same_as_main: false,
  line1: '221B Baker Street',
  line2: 'Flat 4',
  landmark: 'Near the museum',
  city: 'London',
  state: 'Greater London',
  pincode: '110001',
  country: 'India',
  billing_email: '',
  has_gstin: false,
  gstin: '',
  save_as_main: false,
  simulate_failure: false,
};

const mainAddress = {
  line1: '5 Residency Road',
  line2: '',
  landmark: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560025',
  country: 'India',
};

const firstError = (result: ReturnType<typeof checkoutSchema.safeParse>) =>
  result.success ? '' : result.error.issues.map((i) => i.message).join(' ');

describe('checkoutSchema', () => {
  it('exposes +91 / India / false defaults', () => {
    expect(checkoutDefaults.phone_extension).toBe('+91');
    expect(checkoutDefaults.country).toBe('India');
    expect(checkoutDefaults.same_as_main).toBe(false);
    expect(checkoutDefaults.has_gstin).toBe(false);
    expect(checkoutDefaults.simulate_failure).toBe(false);
  });

  it('accepts a fully valid payload with an entered address', () => {
    expect(checkoutSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts a missing phone — only the email is mandatory', () => {
    const result = checkoutSchema.safeParse({ ...valid, phone_number: '', phone_extension: '' });
    expect(result.success).toBe(true);
  });

  it('rejects a phone with alphabetic characters', () => {
    expect(firstError(checkoutSchema.safeParse({ ...valid, phone_number: '98abcde' }))).toMatch(/digits/i);
  });

  it('rejects an invalid email', () => {
    expect(firstError(checkoutSchema.safeParse({ ...valid, email: 'not-an-email' }))).toMatch(/email/i);
  });

  it('requires a billing address on the pod checkout — the invoice needs one', () => {
    const result = checkoutSchema.safeParse({
      ...valid,
      line1: '',
      city: '',
      state: '',
      pincode: '',
    });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['line1', 'city', 'state', 'pincode']));
  });

  it('lets the pod checkout skip the typed address when it reuses the main one', () => {
    const result = checkoutSchema.safeParse({
      ...valid,
      same_as_main: true,
      line1: '',
      city: '',
      state: '',
      pincode: '',
    });
    expect(result.success).toBe(true);
  });

  it('validates the GSTIN only when has_gstin is on', () => {
    // Off: the GSTIN field is ignored entirely, even when malformed.
    expect(checkoutSchema.safeParse({ ...valid, has_gstin: false, gstin: 'NOTAGSTIN' }).success).toBe(true);
    // On: a real 15-character GSTIN passes; lower-case is accepted (validated
    // uppercased). This fixture used to be 14 characters, matching the pattern
    // checkout carried — which no actual GSTIN can satisfy, because position 14
    // is a literal Z. The shape now comes from @duncit/regex.
    expect(checkoutSchema.safeParse({ ...valid, has_gstin: true, gstin: '27AAPFU0939F1ZV' }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...valid, has_gstin: true, gstin: '27aapfu0939f1zv' }).success).toBe(true);
    // 14 characters — one short — is refused, which is what was broken.
    expect(checkoutSchema.safeParse({ ...valid, has_gstin: true, gstin: '27AAPFU0939F1Z' }).success).toBe(false);
    // On but empty is allowed — there is simply nothing to send.
    expect(checkoutSchema.safeParse({ ...valid, has_gstin: true, gstin: '' }).success).toBe(true);
    // On and malformed is rejected.
    expect(firstError(checkoutSchema.safeParse({ ...valid, has_gstin: true, gstin: 'NOTAGSTIN' }))).toMatch(/gstin/i);
  });

  it('accepts an empty billing email but rejects a malformed one', () => {
    expect(checkoutSchema.safeParse({ ...valid, billing_email: '' }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...valid, billing_email: 'billing@acme.io' }).success).toBe(true);
    expect(firstError(checkoutSchema.safeParse({ ...valid, billing_email: 'nope' }))).toMatch(/billing email/i);
  });
});

describe('productCheckoutSchema', () => {
  const firstProductError = (result: ReturnType<typeof productCheckoutSchema.safeParse>) =>
    result.success ? '' : result.error.issues.map((i) => i.message).join(' ');

  it('requires line1/city/state/pincode when NOT same as main', () => {
    expect(firstProductError(productCheckoutSchema.safeParse({ ...valid, line1: 'ab' }))).toMatch(/address line 1/i);
    expect(firstProductError(productCheckoutSchema.safeParse({ ...valid, city: '' }))).toMatch(/city/i);
    expect(firstProductError(productCheckoutSchema.safeParse({ ...valid, state: '' }))).toMatch(/state/i);
    expect(firstProductError(productCheckoutSchema.safeParse({ ...valid, pincode: '12' }))).toMatch(/pincode/i);
  });

  it('skips the address requirement when same as main is checked', () => {
    const result = productCheckoutSchema.safeParse({
      ...valid,
      same_as_main: true,
      line1: '',
      city: '',
      state: '',
      pincode: '',
    });
    expect(result.success).toBe(true);
  });

  it('ships for an account with no profile number', () => {
    expect(productCheckoutSchema.safeParse({ ...valid, phone_number: '' }).success).toBe(true);
  });

  it.each([
    ['nothing', ''],
    ['too short a number', '98765'],
    ['a number no courier can ring', '1234567890'],
  ])('refuses to ship with %s as the delivery phone', (_name, delivery_phone) => {
    const result = productCheckoutSchema.safeParse({ ...valid, delivery_phone });
    expect(result.success ? [] : result.error.issues.map((i) => i.path[0])).toEqual(['delivery_phone']);
    expect(firstProductError(result)).toBe('Enter a valid phone number');
  });

  it('reads the delivery phone past a dialling code and spaces', () => {
    expect(productCheckoutSchema.safeParse({ ...valid, delivery_phone: '+91 98765 43210' }).success).toBe(true);
  });

  it('asks no delivery phone of a pod booking, which ships nothing', () => {
    expect(checkoutSchema.safeParse({ ...valid, delivery_phone: '' }).success).toBe(true);
  });

  it('rejects a malformed phone when one was entered', () => {
    expect(firstProductError(productCheckoutSchema.safeParse({ ...valid, phone_number: '98abcde' }))).toMatch(/digits/i);
  });
});

describe('toCheckoutContact', () => {
  it('normalises the contact block (lowercased email, trimmed name)', () => {
    const parsed = checkoutSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    const payload = toCheckoutContact(parsed.data);
    expect(payload.contact_name).toBe('Jane Doe');
    expect(payload.contact_email).toBe('jane@example.com');
    expect(payload.contact_phone_extension).toBe('+91');
    expect(payload.contact_phone_number).toBe('9876543210');
    expect(payload.simulate_failure).toBe(false);
    expect('billing_address' in payload).toBe(false);
  });
});

describe('toCheckoutBilling', () => {
  it('uses the entered fields and omits empty gstin/email', () => {
    const billing = toCheckoutBilling(valid, mainAddress);
    expect(billing.line1).toBe('221B Baker Street');
    expect(billing.city).toBe('London');
    expect(billing.state).toBe('Greater London');
    expect(billing.pincode).toBe('110001');
    expect(billing.country).toBe('India');
    expect('gstin' in billing).toBe(false);
    expect('email' in billing).toBe(false);
  });

  it('uppercases the GSTIN and only sends a differing billing email', () => {
    const billing = toCheckoutBilling(
      { ...valid, has_gstin: true, gstin: '27aapfu0939f1z', billing_email: 'Billing@Acme.IO' },
      mainAddress,
    );
    expect(billing.gstin).toBe('27AAPFU0939F1Z');
    expect(billing.email).toBe('billing@acme.io');
  });

  it('omits the GSTIN when has_gstin is off, even if one was typed', () => {
    const billing = toCheckoutBilling({ ...valid, has_gstin: false, gstin: '27AAPFU0939F1Z' }, mainAddress);
    expect('gstin' in billing).toBe(false);
  });

  it('drops a billing email equal to the contact email', () => {
    const billing = toCheckoutBilling({ ...valid, billing_email: ' Jane@Example.com ' }, mainAddress);
    expect('email' in billing).toBe(false);
  });

  it('resolves to the main address when same as main is checked', () => {
    const billing = toCheckoutBilling({ ...valid, same_as_main: true, line1: '', city: '' }, mainAddress);
    expect(billing.line1).toBe('5 Residency Road');
    expect(billing.city).toBe('Bengaluru');
    expect(billing.pincode).toBe('560025');
  });

  it('falls back to India when country is blank', () => {
    const billing = toCheckoutBilling({ ...valid, country: '' }, mainAddress);
    expect(billing.country).toBe('India');
  });
});

describe('shouldPersistMainAddress', () => {
  it('saves only when opted in, address is fresh, and no main address exists', () => {
    expect(shouldPersistMainAddress({ ...valid, save_as_main: true }, false)).toBe(true);
  });

  it('never saves when a main address already exists', () => {
    expect(shouldPersistMainAddress({ ...valid, save_as_main: true }, true)).toBe(false);
  });

  it('does not save when the checkbox is off or the address mirrors the main one', () => {
    expect(shouldPersistMainAddress({ ...valid, save_as_main: false }, false)).toBe(false);
    expect(shouldPersistMainAddress({ ...valid, save_as_main: true, same_as_main: true }, false)).toBe(false);
  });

  it('never saves an empty address (the pod checkout allows one)', () => {
    expect(shouldPersistMainAddress({ ...valid, save_as_main: true, line1: '  ' }, false)).toBe(false);
  });
});
