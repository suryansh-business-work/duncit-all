import { logs } from '@observability/log';
import {
  applyVenueTaxProfile,
  collectibleGstin,
  isSpecifiedPremises,
  toVenueTaxProfilePub,
  venueGstinInput,
  type IVenueTaxProfile,
  type VenueTaxProfileInput,
} from '../../venue.tax';

const GSTIN = '27AAAAA0000A1Z5';

type Venue = { gstin?: string; tax_profile?: IVenueTaxProfile | null };
const apply = (input: VenueTaxProfileInput | null | undefined, venue: Venue = { gstin: GSTIN }) => {
  applyVenueTaxProfile(venue, input, 'actor-1');
  return venue.tax_profile;
};
const hotel = (over: Partial<VenueTaxProfileInput> = {}): VenueTaxProfileInput => ({
  registration: 'REGISTERED',
  category: 'HOTEL',
  room_tariff: 9000,
  ...over,
});

describe('venueGstinInput', () => {
  it('upper-cases a well-formed number and reads anything blank as none', () => {
    expect(venueGstinInput(` ${GSTIN.toLowerCase()} `)).toBe(GSTIN);
    expect(venueGstinInput('  ')).toBe('');
    expect(venueGstinInput(undefined)).toBe('');
    expect(venueGstinInput(null)).toBe('');
  });

  it('refuses a number that is not a GSTIN', () => {
    expect(() => venueGstinInput('22ABCDE1234F1A5')).toThrow('Enter a valid 15-character GSTIN');
  });
});

describe('collectibleGstin', () => {
  it('is the GSTIN, except for a composition taxpayer', () => {
    expect(collectibleGstin({ gstin: GSTIN })).toBe(GSTIN);
    expect(collectibleGstin({ gstin: GSTIN, tax_profile: { registration: 'REGISTERED' } })).toBe(GSTIN);
    expect(collectibleGstin({ gstin: GSTIN, tax_profile: { registration: 'COMPOSITION' } })).toBe('');
    expect(collectibleGstin({ gstin: null })).toBe('');
    expect(collectibleGstin(null)).toBe('');
  });
});

describe('isSpecifiedPremises', () => {
  it('needs a hotel above the threshold, or one that opted in', () => {
    expect(isSpecifiedPremises({ category: 'HOTEL', room_tariff: 7500 }, 7500)).toBe(false);
    expect(isSpecifiedPremises({ category: 'HOTEL', room_tariff: 7501 }, 7500)).toBe(true);
    expect(isSpecifiedPremises({ category: 'HOTEL', room_tariff: null }, 7500)).toBe(false);
    expect(isSpecifiedPremises({ category: 'HOTEL', specified_premises_opted_in: true }, 7500)).toBe(true);
    expect(isSpecifiedPremises({ category: 'RESTAURANT', room_tariff: 9000 }, 7500)).toBe(false);
    expect(isSpecifiedPremises(undefined, 7500)).toBe(false);
  });
});

describe('applyVenueTaxProfile', () => {
  it('keeps what is stored when a save carries no declaration', () => {
    const stored: IVenueTaxProfile = { registration: 'REGISTERED', category: 'OTHER', room_tariff: null, specified_premises_opted_in: false };
    const info = jest.spyOn(logs.server, 'info');
    expect(apply(undefined, { gstin: GSTIN, tax_profile: stored })).toBe(stored);
    expect(apply(null, { gstin: GSTIN, tax_profile: stored })).toBe(stored);
    expect(info).not.toHaveBeenCalled();
    info.mockRestore();
  });

  it('stores a hotel declaration and logs who changed it from what', () => {
    const info = jest.spyOn(logs.server, 'info');
    const saved = apply(hotel());
    expect(saved).toEqual({ registration: 'REGISTERED', category: 'HOTEL', room_tariff: 9000, specified_premises_opted_in: false });
    expect(info).toHaveBeenCalledWith('venue', 'taxProfile', { venueId: undefined, actorId: 'actor-1', before: null, after: saved });
    info.mockRestore();
  });

  it('needs no room rate from a hotel that opted in', () => {
    expect(apply(hotel({ room_tariff: null, specified_premises_opted_in: true }))).toMatchObject({
      room_tariff: null,
      specified_premises_opted_in: true,
    });
  });

  it('drops the hotel answers of any other business', () => {
    expect(apply(hotel({ category: 'RESTAURANT', specified_premises_opted_in: true }))).toEqual({
      registration: 'REGISTERED',
      category: 'RESTAURANT',
      room_tariff: null,
      specified_premises_opted_in: false,
    });
  });

  it('lets a venue without a GSTIN say it is unregistered', () => {
    expect(apply({ registration: 'UNREGISTERED', category: 'OTHER' }, { gstin: '' })).toMatchObject({ registration: 'UNREGISTERED' });
  });

  it.each([
    ['an unknown registration', hotel({ registration: 'MAYBE' }), GSTIN, 'Choose how the venue is registered'],
    ['an unknown business type', hotel({ category: 'BAR' }), GSTIN, 'Choose the type of business'],
    ['unregistered with a GSTIN', hotel({ registration: 'UNREGISTERED' }), GSTIN, 'cannot be marked unregistered'],
    ['registered without a GSTIN', hotel(), '', 'Add the venue GSTIN'],
    ['composition with a bad GSTIN', hotel({ registration: 'COMPOSITION' }), 'nope', 'Add the venue GSTIN'],
    ['a hotel with no room rate', hotel({ room_tariff: null }), GSTIN, 'Enter the highest room rate'],
    ['a negative room rate', hotel({ room_tariff: -1 }), GSTIN, 'Enter a room rate from 0'],
    ['a room rate past the bound', hotel({ room_tariff: 10_000_001 }), GSTIN, 'Enter a room rate from 0'],
    ['a room rate that is not a number', hotel({ room_tariff: Number.NaN }), GSTIN, 'Enter a room rate from 0'],
  ])('refuses %s and writes nothing', (_name, input, gstin, message) => {
    const venue: Venue = { gstin };
    expect(() => applyVenueTaxProfile(venue, input, null)).toThrow(message);
    expect(venue.tax_profile).toBeUndefined();
  });
});

describe('toVenueTaxProfilePub', () => {
  it('is null until both the registration and the business type are on file', () => {
    expect(toVenueTaxProfilePub({})).toBeNull();
    expect(toVenueTaxProfilePub({ tax_profile: { registration: 'REGISTERED' } })).toBeNull();
    expect(toVenueTaxProfilePub({ tax_profile: { category: 'HOTEL' } })).toBeNull();
  });

  it('reads an unregistered venue that has since been given a GSTIN as registered', () => {
    const tax_profile = { registration: 'UNREGISTERED' as const, category: 'OTHER' as const };
    expect(toVenueTaxProfilePub({ tax_profile })).toEqual({
      registration: 'UNREGISTERED',
      category: 'OTHER',
      room_tariff: null,
      specified_premises_opted_in: false,
    });
    expect(toVenueTaxProfilePub({ gstin: GSTIN, tax_profile })?.registration).toBe('REGISTERED');
  });
});
