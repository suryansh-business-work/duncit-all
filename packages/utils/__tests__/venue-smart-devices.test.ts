import { describe, expect, it } from 'vitest';
import { VENUE_DEVICE_ROLES } from '../src/venue-devices';
import {
  spacedVenuePairingCode,
  spokenVenuePairingCode,
  VENUE_DEVICE_ROLE_COPY,
  VENUE_DEVICE_ROLE_ORDER,
  venuePairingClock,
  venuePairingSecondsLeft,
} from '../src/venue-smart-devices';

describe('venue smart devices', () => {
  it('offers every job once, the everyday ones first, each with its own words', () => {
    expect(VENUE_DEVICE_ROLE_ORDER).toEqual(['REGISTER', 'KITCHEN', 'CAMERA', 'MANAGER', 'PROCESSOR']);
    expect([...VENUE_DEVICE_ROLE_ORDER].sort()).toEqual([...VENUE_DEVICE_ROLES].sort());
    expect(VENUE_DEVICE_ROLE_COPY.REGISTER).toEqual({
      labelKey: 'venueSmartCameras.devices.roles.register',
      hintKey: 'venueSmartCameras.devices.roles.registerHint',
    });
    const keys = VENUE_DEVICE_ROLE_ORDER.map((role) => VENUE_DEVICE_ROLE_COPY[role].labelKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('counts whole seconds down to a code’s expiry and never below zero', () => {
    const now = Date.parse('2026-12-17T10:00:00.000Z');
    expect(venuePairingSecondsLeft('2026-12-17T10:05:00.000Z', now)).toBe(300);
    expect(venuePairingSecondsLeft('2026-12-17T10:00:00.400Z', now)).toBe(1);
    expect(venuePairingSecondsLeft('2026-12-17T09:59:00.000Z', now)).toBe(0);
  });

  it('reads seconds as m:ss', () => {
    expect(venuePairingClock(300)).toBe('5:00');
    expect(venuePairingClock(65)).toBe('1:05');
    expect(venuePairingClock(0)).toBe('0:00');
  });

  it('splits a code in two halves to read, and digit by digit to hear', () => {
    expect(spacedVenuePairingCode('123456')).toBe('123 456');
    expect(spokenVenuePairingCode('123456')).toBe('1 2 3 4 5 6');
  });
});
