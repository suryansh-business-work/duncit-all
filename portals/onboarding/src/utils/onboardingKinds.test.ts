import { describe, expect, it } from 'vitest';
import { ONBOARDING_KINDS, isOnboardingKind, onboardingKindLabel } from './onboardingKinds';

// A translator that shows which key was asked for, so the mapping itself is asserted.
const t = (key: string) => `t:${key}`;

describe('onboardingKinds', () => {
  it('lists every audience the server enum knows, freelancer last', () => {
    expect(ONBOARDING_KINDS).toEqual(['VENUE', 'HOST', 'ECOMM', 'CLUB_ADMIN', 'FREELANCER']);
  });

  it('accepts each known kind and rejects anything else', () => {
    for (const kind of ONBOARDING_KINDS) expect(isOnboardingKind(kind)).toBe(true);
    expect(isOnboardingKind('freelancer')).toBe(false);
    expect(isOnboardingKind('SELLER')).toBe(false);
    expect(isOnboardingKind('')).toBe(false);
    expect(isOnboardingKind(null)).toBe(false);
    expect(isOnboardingKind(undefined)).toBe(false);
  });

  it('labels each kind through its localization key', () => {
    expect(onboardingKindLabel('VENUE', t)).toBe('t:onboarding.common.venue');
    expect(onboardingKindLabel('HOST', t)).toBe('t:onboarding.common.host');
    expect(onboardingKindLabel('ECOMM', t)).toBe('t:onboarding.surveys.eCommerceBrand');
    expect(onboardingKindLabel('CLUB_ADMIN', t)).toBe('t:onboarding.common.clubAdmin');
    expect(onboardingKindLabel('FREELANCER', t)).toBe('t:onboarding.common.freelancer');
  });

  it('shows an unknown kind as itself instead of a blank label', () => {
    expect(onboardingKindLabel('PET_SITTER', t)).toBe('PET_SITTER');
  });
});
