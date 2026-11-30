import { describe, expect, it } from 'vitest';
import { isAppleOrganizationId, isPlayOrganizationId } from '../regex.mjs';

describe('PLAY_ORGANIZATION_ID', () => {
  it('takes a capital letter followed by 5 to 19 letters or digits', () => {
    for (const id of ['LC0123abcd', 'C0123wxyz', 'A12345', `A${'1'.repeat(19)}`]) expect(isPlayOrganizationId(id)).toBe(true);
  });

  it('refuses a developer account ID, a package name, a lower-case start, spaces and the wrong length', () => {
    for (const id of ['1234567890123456789', 'com.duncit.crm', 'lc0123abcd', 'LC01 23abcd', 'A1234', `A${'1'.repeat(20)}`, '']) {
      expect(isPlayOrganizationId(id)).toBe(false);
    }
  });
});

describe('APPLE_ORGANIZATION_ID', () => {
  it('takes 4 to 20 letters or digits', () => {
    for (const id of ['1234', '2168850', 'A1B2C3', '1'.repeat(20)]) expect(isAppleOrganizationId(id)).toBe(true);
  });

  it('refuses a bundle ID, an Issuer ID, spaces and the wrong length', () => {
    for (const id of ['com.duncit.crm', '69a6de70-03db-47e3-e053-5b8c7c11a4d1', '12 34', '123', '1'.repeat(21), '']) {
      expect(isAppleOrganizationId(id)).toBe(false);
    }
  });
});
