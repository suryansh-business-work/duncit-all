import { describe, expect, it } from 'vitest';

import {
  emptyWarehouseValues,
  toSaveWarehouseVariables,
  warehouseSchema,
  warehouseToValues,
} from '../src/schemas/warehouse';

const valid = {
  ...emptyWarehouseValues,
  nickname: 'Main store',
  contact_name: 'Riya Sharma',
  phone: '+91 98450 12345',
  email: 'ops@paws.in',
  address_line1: '221B, Indiranagar 2nd Stage',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
};

const errorsOf = (input: Record<string, unknown>) => {
  const result = warehouseSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}=${issue.message}`);
};

describe('a pickup address', () => {
  it('accepts what ShipRocket accepts', () => {
    expect(errorsOf(valid)).toEqual([]);
  });

  it.each([
    ['nickname', 'x'.repeat(37), 'Address nickname must be 36 characters or fewer'],
    ['contact_name', 'R', 'Contact name must be at least 2 characters'],
    ['phone', '12345', 'Phone must be a valid 10-digit mobile number'],
    ['email', 'ops@', 'Enter a valid email'],
    ['address_line1', 'Lane 4', 'Address line 1 must be at least 10 characters'],
    ['address_line2', 'x'.repeat(161), 'Address line 2 must be 160 characters or fewer'],
    ['city', 'Ba', 'City must be at least 3 characters'],
    ['state', 'K', 'State must be at least 2 characters'],
    ['pincode', '5600', 'Enter a valid 6-digit pincode'],
    ['country', 'I', 'Country must be at least 2 characters'],
  ])('refuses a %s ShipRocket would refuse', (field, value, message) => {
    expect(errorsOf({ ...valid, [field]: value })).toContain(`${field}=${message}`);
  });
});

describe('warehouseToValues', () => {
  it('starts blank, in India, without a saved address', () => {
    expect(warehouseToValues(null)).toEqual(emptyWarehouseValues);
    expect(warehouseToValues()).not.toBe(emptyWarehouseValues);
  });

  it('fills a saved address, its missing parts blank and its country India when none', () => {
    expect(warehouseToValues({ nickname: 'Main', phone: null, country: '', is_default: true })).toEqual({
      ...emptyWarehouseValues,
      nickname: 'Main',
      is_default: true,
    });
    expect(warehouseToValues({ country: 'Nepal', is_default: null })).toMatchObject({ country: 'Nepal', is_default: false });
    expect(warehouseToValues(valid)).toEqual(valid);
  });
});

describe('toSaveWarehouseVariables', () => {
  it('always sends the BRAND owner the server requires', () => {
    expect(toSaveWarehouseVariables('b1', null, valid)).toEqual({
      brand_doc_id: 'b1',
      id: null,
      input: { ...valid, owner_kind: 'BRAND' },
    });
    expect(toSaveWarehouseVariables('b1', 'w1', valid).id).toBe('w1');
  });
});
