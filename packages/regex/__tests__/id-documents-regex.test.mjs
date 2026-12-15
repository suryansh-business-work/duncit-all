import { describe, expect, it } from 'vitest';
import {
  DRIVING_LICENCE,
  ELECTRICITY_CONSUMER_NUMBER,
  PASSPORT_NUMBER,
  VOTER_ID,
  isDrivingLicence,
  isElectricityConsumerNumber,
  isPassportNumber,
  isVoterId,
  toIdNumber,
} from '../regex.mjs';

describe('toIdNumber', () => {
  it('upper-cases and drops the spaces, slashes and dashes a number is printed with', () => {
    expect(toIdNumber('mh-02 2008/0012345')).toBe('MH0220080012345');
    expect(toIdNumber('  abc 123 4567 ')).toBe('ABC1234567');
  });

  it('keeps every other character, so a bad one still fails the check after it', () => {
    expect(toIdNumber('K12.34567')).toBe('K12.34567');
  });

  it('answers an empty string for a null or undefined field', () => {
    expect(toIdNumber(null)).toBe('');
    expect(toIdNumber(undefined)).toBe('');
  });
});

describe('DRIVING_LICENCE', () => {
  it('accepts the state, RTO, issue year and 7-digit serial', () => {
    expect(isDrivingLicence('MH0220080012345')).toBe(true);
    expect(isDrivingLicence('UP3219990000001')).toBe(true);
    expect(isDrivingLicence(toIdNumber('dl-04 2015 1234567'))).toBe(true);
  });

  it('rejects a year outside 19xx/20xx, a wrong length, lower case or separators left in', () => {
    expect(isDrivingLicence('MH0218080012345')).toBe(false);
    expect(isDrivingLicence('MH022008001234')).toBe(false);
    expect(isDrivingLicence('MH02200800123456')).toBe(false);
    expect(isDrivingLicence('mh0220080012345')).toBe(false);
    expect(isDrivingLicence('MH-0220080012345')).toBe(false);
    expect(DRIVING_LICENCE.test('')).toBe(false);
  });
});

describe('VOTER_ID', () => {
  it('accepts 3 letters then 7 digits', () => {
    expect(isVoterId('ABC1234567')).toBe(true);
  });

  it('rejects other shapes', () => {
    expect(isVoterId('AB12345678')).toBe(false);
    expect(isVoterId('ABC123456')).toBe(false);
    expect(isVoterId('ABC12345678')).toBe(false);
    expect(VOTER_ID.test('abc1234567')).toBe(false);
  });
});

describe('PASSPORT_NUMBER', () => {
  it('accepts a series letter then 7 digits', () => {
    expect(isPassportNumber('K1234567')).toBe(true);
    expect(isPassportNumber('A9000001')).toBe(true);
  });

  it('rejects the unissued Q, X and Z series, a 0 first or last digit, and a wrong length', () => {
    for (const bad of ['Q1234567', 'X1234567', 'Z1234567', 'K0234567', 'K1234560', 'K123456', 'K12345678', '12345678']) {
      expect(isPassportNumber(bad)).toBe(false);
    }
    expect(PASSPORT_NUMBER.test('k1234567')).toBe(false);
  });
});

describe('ELECTRICITY_CONSUMER_NUMBER', () => {
  it('accepts 6 to 20 letters and digits', () => {
    expect(isElectricityConsumerNumber('123456')).toBe(true);
    expect(isElectricityConsumerNumber('A1B2C3D4E5F6G7H8I9J0')).toBe(true);
    expect(isElectricityConsumerNumber(toIdNumber('0123/456-789'))).toBe(true);
  });

  it('rejects too short, too long, or anything but letters and digits', () => {
    expect(isElectricityConsumerNumber('12345')).toBe(false);
    expect(isElectricityConsumerNumber('A1B2C3D4E5F6G7H8I9J01')).toBe(false);
    expect(isElectricityConsumerNumber('1234.567')).toBe(false);
    expect(ELECTRICITY_CONSUMER_NUMBER.test('')).toBe(false);
  });
});
