import { describe, expect, it } from 'vitest';
import {
  isVenueDeviceSessionEnded,
  VENUE_DEVICE_GROUP,
  VENUE_DEVICE_POWER_KEYS,
  VENUE_DEVICE_POWERS,
  VENUE_DEVICE_ROLES,
  VENUE_DEVICE_SESSION_ENDED,
  VENUE_PAIRING_QR_PREFIX,
  venueDeviceCan,
  venuePairingCode,
  venuePairingCodeFromQr,
} from '../src/venue-devices';

const PAYMENT_POWERS = ['BILLING', 'TAKE_PAYMENTS', 'CLOSE_SHIFT'] as const;

describe('what each paired device may do', () => {
  it('lists the five roles in the order the pairing screen offers them', () => {
    expect(VENUE_DEVICE_ROLES).toEqual(['MANAGER', 'REGISTER', 'KITCHEN', 'CAMERA', 'PROCESSOR']);
  });

  it('never lets a camera phone or an AI processor touch a bill or a payment', () => {
    for (const role of ['CAMERA', 'PROCESSOR'] as const) {
      for (const power of PAYMENT_POWERS) expect(venueDeviceCan(role, power)).toBe(false);
      expect(VENUE_DEVICE_POWERS[role]).toEqual(['CAMERA_REPORT']);
    }
  });

  it('gives the register the counter and the kitchen only its orders', () => {
    for (const power of PAYMENT_POWERS) expect(venueDeviceCan('REGISTER', power)).toBe(true);
    expect(venueDeviceCan('REGISTER', 'MANAGE_DEVICES')).toBe(false);
    expect(venueDeviceCan('KITCHEN', 'UPDATE_ORDER_STATUS')).toBe(true);
    expect(venueDeviceCan('KITCHEN', 'TAKE_PAYMENTS')).toBe(false);
  });

  it('gives a manager every power except reporting as a camera', () => {
    expect(VENUE_DEVICE_POWERS.MANAGER).toEqual(VENUE_DEVICE_POWER_KEYS.filter((power) => power !== 'CAMERA_REPORT'));
  });

  it('files the staff screens apart from the local AI devices', () => {
    expect(VENUE_DEVICE_ROLES.filter((role) => VENUE_DEVICE_GROUP[role] === 'LOCAL_AI')).toEqual(['CAMERA', 'PROCESSOR']);
  });
});

describe('the pairing code', () => {
  it('reads six digits typed with spaces or dashes, and refuses anything else', () => {
    expect(venuePairingCode('123 456')).toBe('123456');
    expect(venuePairingCode('12-34-56')).toBe('123456');
    expect(venuePairingCode('12345')).toBeNull();
    expect(venuePairingCode('12345a')).toBeNull();
    expect(venuePairingCode(null)).toBeNull();
  });

  it('reads the code from a pairing QR and ignores every other QR', () => {
    expect(venuePairingCodeFromQr(`${VENUE_PAIRING_QR_PREFIX}004213`)).toBe('004213');
    expect(venuePairingCodeFromQr(`  ${VENUE_PAIRING_QR_PREFIX}004213 `)).toBe('004213');
    expect(venuePairingCodeFromQr(`${VENUE_PAIRING_QR_PREFIX}12`)).toBeNull();
    expect(venuePairingCodeFromQr('https://duncit.com/pair?code=004213')).toBeNull();
    expect(venuePairingCodeFromQr(undefined)).toBeNull();
  });

  it('knows a signed-out device from any other failure', () => {
    expect(isVenueDeviceSessionEnded({ errors: [{ message: 'x', extensions: { code: VENUE_DEVICE_SESSION_ENDED } }] })).toBe(true);
    expect(isVenueDeviceSessionEnded({ errors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }] })).toBe(false);
    expect(isVenueDeviceSessionEnded(new Error('Failed to fetch'))).toBe(false);
  });
});
