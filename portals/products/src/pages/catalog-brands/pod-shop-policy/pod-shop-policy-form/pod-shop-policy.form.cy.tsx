import { describe, expect, it } from 'vitest';
import { makePodShopPolicySchema, toPolicyFormValues, toPolicyInput } from './pod-shop-policy.types';

const schema = makePodShopPolicySchema(((key: string) => key) as never);

const unset = {
  returns_allowed: null,
  return_window_days: null,
  delivery_fee: null,
  free_delivery_min: null,
  commission_returned_on_refund: null,
  customer_care_phone: '',
  customer_care_email: '',
};

const errorPaths = (values: object) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('pod shop policy schema', () => {
  it('accepts a brand with nothing set and sends it back as nothing set', () => {
    const values = toPolicyFormValues(unset);
    expect(errorPaths(values)).toEqual([]);
    expect(toPolicyInput(values)).toEqual(unset);
  });

  it('requires a window of 1 to 30 whole days only when returns are allowed', () => {
    const values = toPolicyFormValues(unset);
    for (const days of ['', '0', '31', '1.5', 'x']) {
      expect(errorPaths({ ...values, returns: 'yes', return_window_days: days })).toEqual(['return_window_days']);
    }
    expect(errorPaths({ ...values, returns: 'yes', return_window_days: '30' })).toEqual([]);
    expect(errorPaths({ ...values, returns: 'no', return_window_days: '' })).toEqual([]);
  });

  it('refuses a negative or non-numeric amount and a malformed phone or email', () => {
    const values = toPolicyFormValues(unset);
    expect(errorPaths({ ...values, delivery_fee: '-1', free_delivery_min: 'free' })).toEqual([
      'delivery_fee',
      'free_delivery_min',
    ]);
    expect(errorPaths({ ...values, customer_care_phone: '12345', customer_care_email: 'care@' })).toEqual([
      'customer_care_phone',
      'customer_care_email',
    ]);
  });
});
