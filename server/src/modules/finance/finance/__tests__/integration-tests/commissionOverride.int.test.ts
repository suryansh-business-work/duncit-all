jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { venueService } from '@modules/venues/venue/venue.service';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ecommBrandService } from '@modules/venues/ecommBrand/ecommBrand.service';
import { venueResolvers } from '@modules/venues/venue/venue.resolver';
import { getFinanceSettings } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import { resolveEffectiveRates } from '../../settlement.service';
import { commissionOverride, commissionSet, commissionWrite } from '../../commissionOverride';

const M = financeResolvers.Mutation as any;
const finance = makeContext({ roles: ['SUPER_ADMIN'] });
let seq = 0;

const seedHost = () => UserModel.create({ auth: { email: `override-host${++seq}@x.com` }, profile: { first_name: 'Asha' } });

const seedVenue = async () => {
  const owner = await seedHost();
  return VenueModel.create({ owner_user_id: owner._id, venue_name: 'Cafe', owner_email: `override-venue${++seq}@x.com` });
};

const setHost = (userId: unknown, pct: number | null | undefined, exact?: boolean) =>
  M.setHostDeductions({}, { user_id: String(userId), host_commission_pct: pct, exact }, finance);

const hostRate = async (userId: unknown) => (await resolveEffectiveRates({ hostUserId: String(userId) })).host_commission_percent;

describe('commission override rules', () => {
  it('reads a stored 0 as unset unless it was filled in', () => {
    expect(commissionOverride(0, false)).toBeNull();
    expect(commissionOverride(undefined, undefined)).toBeNull();
    expect(commissionOverride(null, null)).toBeNull();
    expect(commissionOverride(0, true)).toBe(0);
    expect(commissionOverride(12, false)).toBe(12);
  });

  it('turns each kind of write into the stored pair', () => {
    expect(commissionWrite(undefined, true)).toEqual({});
    expect(commissionWrite(null, true)).toEqual({ pct: 0, zero: false });
    expect(commissionWrite(8, false)).toEqual({ pct: 8, zero: false });
    expect(commissionWrite(0, true)).toEqual({ pct: 0, zero: true });
    // An older client sends 0 for "not set": it may not set or clear a real 0%.
    expect(commissionWrite(0, undefined)).toEqual({ pct: 0 });
    expect(commissionSet('a.pct', 'a.zero', { pct: 0 })).toEqual({ 'a.pct': 0 });
    expect(commissionSet('p', 'z', { pct: 0, zero: true })).toEqual({ p: 0, z: true });
    expect(commissionSet('p', 'z', {})).toEqual({});
  });
});

describe('a host commission of 0', () => {
  it('settles at 0%, and returns to the default once emptied', async () => {
    const host = await seedHost();
    const standard = (await getFinanceSettings()).default_host_commission_pct;
    expect(standard).toBeGreaterThan(0);

    await setHost(host._id, 0, true);
    expect(await hostRate(host._id)).toBe(0);

    // A stale client re-saving its 0 leaves the real 0% in place.
    await setHost(host._id, 0);
    expect(await hostRate(host._id)).toBe(0);

    await setHost(host._id, null, true);
    expect(await hostRate(host._id)).toBe(standard);

    // ...and on an unset host, a stale client's 0 does not become a real 0%.
    await setHost(host._id, 0);
    expect(await hostRate(host._id)).toBe(standard);
  });

  it('refuses a percent outside 0 to 100', async () => {
    const host = await seedHost();
    await expect(setHost(host._id, 101, true)).rejects.toThrow(/between 0 and 100/);
  });
});

describe('a venue commission of 0', () => {
  it('settles at 0% and reports it apart from an unset one', async () => {
    const venue = await seedVenue();
    const id = String(venue._id);
    const standard = (await getFinanceSettings()).default_venue_commission_pct;
    const rate = async () => (await resolveEffectiveRates({ venueId: id })).venue_commission_percent;

    const zero = await venueService.setDeductions(id, 0, 0, true);
    expect(zero).toMatchObject({ venue_commission_pct: 0, venue_commission_override: 0 });
    expect(await rate()).toBe(0);

    const cleared = await venueService.setDeductions(id, 0, null, true);
    expect(cleared.venue_commission_override).toBeNull();
    expect(await rate()).toBe(standard);
  });
});

describe('a brand commission of 0', () => {
  it('is kept as a real 0% until the field is emptied', async () => {
    const owner = await seedHost();
    const brand = await EcommBrandModel.create({ owner_user_id: owner._id, brand_name: 'Acme' });
    const id = String(brand._id);

    expect((await ecommBrandService.setCommission(id, 0, true)).product_commission_override).toBe(0);
    expect((await ecommBrandService.setCommission(id, 9, true)).product_commission_override).toBe(9);
    expect((await ecommBrandService.setCommission(id, null, true)).product_commission_override).toBeNull();
    expect((await ecommBrandService.setCommission(id, 0)).product_commission_override).toBeNull();

    // Leaving the value out changes nothing.
    await ecommBrandService.setCommission(id, 7, true);
    expect((await ecommBrandService.setCommission(id)).product_commission_override).toBe(7);
  });
});

describe('setVenueDeductions', () => {
  it('passes the filled 0 through as a real 0% for finance staff', async () => {
    const venue = await seedVenue();
    const saved = await (venueResolvers.Mutation as any).setVenueDeductions(
      {},
      { venue_doc_id: String(venue._id), venue_share_pct: 0, venue_commission_pct: 0, exact: true },
      finance,
    );
    expect(saved.venue_commission_override).toBe(0);
  });
});
