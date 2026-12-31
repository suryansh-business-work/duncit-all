import { describe, expect, it } from 'vitest';
import { STUDIO_OPTIONS_ENTRY } from '../src/studio-options';
import {
  EMAIL_GATED_STUDIO_MODES,
  STUDIO_EMAIL_GATE_KEYS,
  STUDIO_HINT_KEY,
  STUDIO_ROLE_LABEL_KEY,
  heldStudioModes,
  studioModeFor,
  studioNeedsVerifiedEmail,
  studioSwitchOrder,
} from '../src/studio-switcher';

const EVERY_ROLE = ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER'];

describe('STUDIO_ROLE_LABEL_KEY', () => {
  it('names each partner role with its own translation key', () => {
    expect(STUDIO_ROLE_LABEL_KEY).toEqual({
      HOST: 'mweb.studioOptions.roleHost',
      VENUE: 'mweb.studioOptions.roleVenue',
      ECOMM: 'mweb.studioOptions.roleBrand',
      CLUB: 'mweb.studioOptions.roleClub',
    });
  });
});

describe('heldStudioModes', () => {
  it('offers only the partner roles the user holds, in switcher order, never USER', () => {
    expect(heldStudioModes(EVERY_ROLE)).toEqual(['HOST', 'VENUE', 'ECOMM', 'CLUB']);
    expect(heldStudioModes(['CLUB_ADMIN', 'HOST'])).toEqual(['HOST', 'CLUB']);
    expect(heldStudioModes(['VENUE_OWNER'])).toEqual(['VENUE']);
  });

  it('is empty for a user with no partner role', () => {
    expect(heldStudioModes([])).toEqual([]);
    expect(heldStudioModes(['USER', 'ADMIN'])).toEqual([]);
  });

  it('drops the brand role while products are switched off', () => {
    expect(heldStudioModes(EVERY_ROLE, { products: false })).toEqual(['HOST', 'VENUE', 'CLUB']);
    expect(heldStudioModes(['ECOMM_MANAGER'], { products: false })).toEqual([]);
    expect(heldStudioModes(['ECOMM_MANAGER'], { products: true })).toEqual(['ECOMM']);
  });
});

describe('studioModeFor', () => {
  it('opens on the remembered role while the user still holds it', () => {
    expect(studioModeFor('CLUB', EVERY_ROLE)).toBe('CLUB');
    expect(studioModeFor('VENUE', ['HOST', 'VENUE_OWNER'])).toBe('VENUE');
  });

  it('falls back to the first held role from User mode or a role since revoked', () => {
    expect(studioModeFor('USER', ['VENUE_OWNER', 'CLUB_ADMIN'])).toBe('VENUE');
    expect(studioModeFor('HOST', ['CLUB_ADMIN'])).toBe('CLUB');
  });

  it('leaves a remembered brand role for the next held one once products are off', () => {
    expect(studioModeFor('ECOMM', ['ECOMM_MANAGER', 'CLUB_ADMIN'], { products: false })).toBe('CLUB');
  });

  it('is null for a user with no partner role', () => {
    expect(studioModeFor('USER', [])).toBeNull();
    expect(studioModeFor('HOST', [])).toBeNull();
    expect(studioModeFor('ECOMM', ['ECOMM_MANAGER'], { products: false })).toBeNull();
  });
});

describe('studioNeedsVerifiedEmail', () => {
  it('gates exactly the Host, Venue and Club Admin studios', () => {
    expect(EMAIL_GATED_STUDIO_MODES).toEqual(['HOST', 'VENUE', 'CLUB']);
  });

  it('shuts Host, Venue and Club Admin while the email is unverified', () => {
    for (const mode of ['HOST', 'VENUE', 'CLUB'] as const) {
      expect(studioNeedsVerifiedEmail(mode, false)).toBe(true);
    }
  });

  it('treats an unknown verification state as unverified', () => {
    expect(studioNeedsVerifiedEmail('HOST', null)).toBe(true);
    expect(studioNeedsVerifiedEmail('CLUB', undefined)).toBe(true);
  });

  it('opens every studio once the email is verified', () => {
    for (const mode of ['HOST', 'VENUE', 'CLUB', 'ECOMM', 'USER'] as const) {
      expect(studioNeedsVerifiedEmail(mode, true)).toBe(false);
    }
  });

  it('never gates the Brand studio or User mode', () => {
    expect(studioNeedsVerifiedEmail('ECOMM', false)).toBe(false);
    expect(studioNeedsVerifiedEmail('USER', false)).toBe(false);
    expect(studioNeedsVerifiedEmail('ECOMM', null)).toBe(false);
  });
});

describe('studioSwitchOrder', () => {
  it('leads with the studio in effect, whichever was used last', () => {
    expect(studioSwitchOrder('VENUE', 'CLUB', EVERY_ROLE)).toEqual(['VENUE', 'HOST', 'ECOMM', 'CLUB']);
  });

  it('leads with the last used one in User mode, else keeps the switcher order', () => {
    expect(studioSwitchOrder('USER', 'CLUB', EVERY_ROLE)).toEqual(['CLUB', 'HOST', 'VENUE', 'ECOMM']);
    expect(studioSwitchOrder('USER', null, EVERY_ROLE)).toEqual(['HOST', 'VENUE', 'ECOMM', 'CLUB']);
  });

  it('never lists a studio the account does not hold, or a brand while products are off', () => {
    expect(studioSwitchOrder('VENUE', 'ECOMM', ['HOST'])).toEqual(['HOST']);
    expect(studioSwitchOrder('ECOMM', 'ECOMM', ['ECOMM_MANAGER'], { products: false })).toEqual([]);
    expect(studioSwitchOrder('USER', null, [])).toEqual([]);
  });

  it('has a line for every studio', () => {
    expect(Object.keys(STUDIO_HINT_KEY).sort()).toEqual(['CLUB', 'ECOMM', 'HOST', 'VENUE']);
  });
});
