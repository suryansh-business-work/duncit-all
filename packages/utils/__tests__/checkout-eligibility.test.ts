import { describe, expect, it } from 'vitest';
import {
  CHECKOUT_REQUIREMENT_KEYS,
  missingCheckoutRequirements,
} from '../src/checkout-eligibility';

describe('CHECKOUT_REQUIREMENT_KEYS', () => {
  it('maps the one requirement to its mweb.checkout key, and nothing else', () => {
    // mWeb and native share one bundle (rule 27): a renamed or extra entry here
    // would render the card's line as a raw key.
    expect(CHECKOUT_REQUIREMENT_KEYS).toEqual({
      CONTACT_VERIFIED: 'mweb.checkout.needContactVerified',
    });
  });
});

describe('missingCheckoutRequirements', () => {
  it('is ready once the email is verified, with no phone at all', () => {
    expect(missingCheckoutRequirements({ isEmailVerified: true })).toEqual([]);
  });

  it('is ready once the WhatsApp number is verified, with no email at all', () => {
    expect(
      missingCheckoutRequirements({ whatsappVerifiedAt: '2026-01-05T10:00:00.000Z' })
    ).toEqual([]);
  });

  it('asks for one of the two when neither is proved', () => {
    expect(
      missingCheckoutRequirements({ isEmailVerified: false, whatsappVerifiedAt: null })
    ).toEqual(['CONTACT_VERIFIED']);
    expect(missingCheckoutRequirements({})).toEqual(['CONTACT_VERIFIED']);
  });

  it('hands out a fresh list each call, so a consumer mutating its copy cannot poison the next', () => {
    missingCheckoutRequirements({}).pop();
    expect(missingCheckoutRequirements({})).toEqual(['CONTACT_VERIFIED']);
  });
});
