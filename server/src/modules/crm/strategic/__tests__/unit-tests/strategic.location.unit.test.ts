import type { PublicIdentity } from '../../strategic.profile';
import { isSameListing } from '../../strategic.location';
import { CENTRE, CITY, listing } from '../fixtures.lower';

/** A Google listing is only this business when it carries its phone or website, or, for a place, its exact name in its city. */

const identity = (over: Partial<PublicIdentity> = {}): PublicIdentity => ({ phones: [], emails: [], website: '', instagram: '', ...over });
const place = { name: 'Clay Barn', city: CITY, isPlace: true };

describe('isSameListing', () => {
  it('recognises the same phone however it is written, and the same website', () => {
    const other = { ...place, name: 'Another name', isPlace: false };
    expect(isSameListing(listing('X', CENTRE, { phone: '098765 43210' }), identity({ phones: ['+91 98765-43210'] }), other)).toBe(true);
    expect(isSameListing(listing('X', CENTRE, { website: 'https://www.claybarn.in/' }), identity({ website: 'claybarn.in' }), other)).toBe(true);
    expect(
      isSameListing(
        listing('X', CENTRE, { phone: '9800000000', website: 'https://loft.in' }),
        identity({ phones: ['9876543210'], website: 'claybarn.in' }),
        other
      )
    ).toBe(false);
  });

  it('a place may be recognised by its exact name in its own city', () => {
    expect(isSameListing(listing('CLAY BARN!', CENTRE), identity(), place)).toBe(true);
    expect(isSameListing(listing('Clay Barn Two', CENTRE), identity(), place)).toBe(false);
    expect(isSameListing(listing('Clay Barn', CENTRE, { address: '1 MG Road, Pune' }), identity(), place)).toBe(false);
    expect(isSameListing(listing('Clay Barn', CENTRE), identity(), { ...place, city: '' })).toBe(false);
  });

  it("a person's name on a listing proves nothing", () => {
    expect(isSameListing(listing('Clay Barn', CENTRE), identity(), { ...place, isPlace: false })).toBe(false);
  });
});
