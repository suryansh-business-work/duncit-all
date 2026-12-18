import { farApart, partnerSeen, sameContact, type KnownPartner } from '../../strategic.identity';
import type { Located } from '../../strategic.entities';
import { AREA_CENTRE, CENTRE, entityDoc, kmNorth, newId, placeOf } from '../fixtures.lower';

/** When two sightings are one business, and when they are two addresses of one brand. */

const at = (km: number, precision: 'EXACT' | 'AREA' = 'EXACT'): Located => ({ point: kmNorth(km), place: placeOf({ precision }) });
const partner = (keys: string[] = [], over: Parameters<typeof entityDoc>[1] = {}): KnownPartner => ({
  entity: entityDoc('VENUE', { partner_id: newId(), ...over }),
  keys: new Set(keys),
});
const sighting = (over: Partial<Parameters<typeof partnerSeen>[0]> = {}) => ({
  type: 'VENUE' as const,
  name: 'Clay Barn',
  phones: [],
  emails: [],
  located: null,
  ...over,
});

describe('farApart', () => {
  it('two exact points more than 250 metres apart are two addresses', () => {
    expect(farApart(at(0.2), entityDoc('VENUE'))).toBe(false);
    expect(farApart(at(0.3), entityDoc('VENUE'))).toBe(true);
  });

  it('a locality or an unknown place cannot say they are apart', () => {
    expect(farApart(null, entityDoc('VENUE'))).toBe(false);
    expect(farApart(at(9, 'AREA'), entityDoc('VENUE'))).toBe(false);
    expect(farApart(at(9), entityDoc('VENUE', { place: placeOf({ precision: 'AREA' }) }))).toBe(false);
    expect(farApart(at(9), entityDoc('VENUE', { place: null, geo: undefined }))).toBe(false);
    expect(farApart(at(9), entityDoc('VENUE', { geo: undefined }))).toBe(false);
  });
});

describe('sameContact', () => {
  it('one number or address in common is enough, however it is written', () => {
    expect(sameContact({ phones: ['098765 43210'] }, { phones: ['1', '+919876543210'] })).toBe(true);
    expect(sameContact({ emails: ['Hello@Barn.in'] }, { phones: null, emails: ['hello@barn.in'] })).toBe(true);
    expect(sameContact({ phones: ['9876543210'] }, { phones: ['9876543211'], emails: [] })).toBe(false);
    expect(sameContact({}, {})).toBe(false);
  });
});

describe('partnerSeen', () => {
  it('is the partner that answers on the same number or address, however written and wherever it was seen', () => {
    const known = [partner(['phone:9876543210']), partner(['email:hello@barn.in'], { name: 'Loft' })];
    expect(partnerSeen(sighting({ name: 'Other', phones: ['+91 98765 43210'], located: at(9) }), known)).toBe(known[0].entity);
    expect(partnerSeen(sighting({ emails: [' Hello@Barn.in '] }), known)).toBe(known[1].entity);
    expect(partnerSeen(sighting({ phones: ['123'], emails: [''] }), known)).toBeNull();
  });

  it('is nobody when two partners share the number, or the partner is another kind', () => {
    const shared = [partner(['phone:9876543210']), partner(['phone:9876543210'])];
    expect(partnerSeen(sighting({ phones: ['9876543210'], located: at(0) }), shared)).toBeNull();
    expect(partnerSeen({ ...sighting({ phones: ['9876543210'] }), type: 'HOST' }, shared.slice(0, 1))).toBeNull();
  });

  it('without a contact in common it needs the same name at the same exact spot', () => {
    const known = [partner()];
    expect(partnerSeen(sighting({ name: 'CLAY  barn!', located: at(0.1) }), known)).toBe(known[0].entity);
    expect(partnerSeen(sighting({ name: 'Clay Barn Two', located: at(0.1) }), known)).toBeNull();
    expect(partnerSeen(sighting({ located: at(1) }), known)).toBeNull();
    expect(partnerSeen(sighting({ located: at(0, 'AREA') }), known)).toBeNull();
    expect(partnerSeen(sighting(), known)).toBeNull();
    expect(partnerSeen(sighting({ located: { point: CENTRE, place: placeOf() } }), [partner(), partner()])).toBeNull();
    expect(partnerSeen(sighting({ located: { point: AREA_CENTRE, place: placeOf() } }), [partner([], { geo: undefined })])).toBeNull();
  });
});
