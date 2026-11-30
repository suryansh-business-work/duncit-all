/**
 * The venue-offer pricing switches against a real database: how they resolve
 * host → venue → Finance › Default Deductions, who may read and write each
 * level through the API, what the user change log records, and that Finance's
 * defaults round-trip through updateFinanceSettings.
 */
import { Types } from 'mongoose';
import { makeContext, type TokenUser } from '@test/harness';
import { requestIdentity } from '@observability/requestIdentity';
import { UserModel } from '@modules/access/user/user.model';
import { UserChangeLogModel } from '@modules/access/userAudit/userAudit.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { FinanceSettingsModel } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import { resolvePricingInclusion, type InclusionOverride } from '../../pricingInclusion';

// The first write in a fresh database creates every collection and index.
jest.setTimeout(30_000);

const Q = financeResolvers.Query;
const M = financeResolvers.Mutation;
const INCLUSIVE = { gst_inclusive: true, commission_inclusive: true };
const EXCLUSIVE = { gst_inclusive: false, commission_inclusive: false };
const FORBIDDEN = { extensions: { code: 'FORBIDDEN' } };
const BAD_INPUT = { extensions: { code: 'BAD_USER_INPUT' } };

let seq = 0;

async function seedUser(finance: InclusionOverride = {}, city = 'Pune') {
  return UserModel.create({
    auth: { email: `incl${++seq}@x.com` },
    profile: { first_name: 'Asha', last_name: 'Host', city },
    finance,
  });
}

async function seedVenue(own: InclusionOverride = {}) {
  return VenueModel.create({ owner_user_id: new Types.ObjectId(), venue_name: `Deck ${++seq}`, ...own });
}

const ctx = (user: TokenUser) => makeContext(user);
const storedFinance = async (id: unknown) =>
  (await UserModel.findById(id).lean<{ finance?: InclusionOverride }>())?.finance ?? {};
/** The user change log's entries for the two switches. */
const logRows = (id: unknown) =>
  UserChangeLogModel.find({ user_id: id, field: { $in: ['finance.venue_gst_inclusive', 'finance.venue_commission_inclusive'] } })
    .sort({ field: 1 })
    .lean();

describe('resolvePricingInclusion', () => {
  it("answers Finance's default — Inclusive for both — when no host or venue says otherwise", async () => {
    await expect(resolvePricingInclusion({})).resolves.toEqual(INCLUSIVE);
  });

  it('reads a settings record written before the switches as Inclusive', async () => {
    await FinanceSettingsModel.collection.insertOne({ singleton_key: 'finance', updated_at: new Date() });
    await expect(resolvePricingInclusion({ venueId: (await seedVenue())._id })).resolves.toEqual(INCLUSIVE);
  });

  it("follows Finance's saved default when it is set to on top", async () => {
    await FinanceSettingsModel.create({ singleton_key: 'finance', venue_gst_inclusive: false, venue_commission_inclusive: false });
    const host = await seedUser();
    const venue = await seedVenue();
    await expect(resolvePricingInclusion({ hostUserId: host._id, venueId: venue._id })).resolves.toEqual(EXCLUSIVE);
  });

  it("lets the venue's switch win over the default, each switch on its own", async () => {
    const venue = await seedVenue({ venue_gst_inclusive: false, venue_commission_inclusive: null });
    await expect(resolvePricingInclusion({ venueId: String(venue._id) })).resolves.toEqual({
      gst_inclusive: false,
      commission_inclusive: true,
    });
  });

  it("lets the host's switch win over the venue's, and a host who follows takes the venue's", async () => {
    const venue = await seedVenue({ venue_gst_inclusive: false, venue_commission_inclusive: false });
    const host = await seedUser({ venue_gst_inclusive: true, venue_commission_inclusive: null });
    await expect(resolvePricingInclusion({ hostUserId: String(host._id), venueId: venue._id })).resolves.toEqual({
      gst_inclusive: true,
      commission_inclusive: false,
    });
    const follower = await seedUser();
    await expect(resolvePricingInclusion({ hostUserId: follower._id, venueId: venue._id })).resolves.toEqual(EXCLUSIVE);
  });

  it('ignores an id that is not one, and a host or venue that does not exist', async () => {
    await FinanceSettingsModel.create({ singleton_key: 'finance', venue_gst_inclusive: false, venue_commission_inclusive: true });
    const expected = { gst_inclusive: false, commission_inclusive: true };
    await expect(resolvePricingInclusion({ hostUserId: 'not-an-id', venueId: 'nope' })).resolves.toEqual(expected);
    await expect(
      resolvePricingInclusion({ hostUserId: new Types.ObjectId(), venueId: new Types.ObjectId() })
    ).resolves.toEqual(expected);
    await expect(resolvePricingInclusion({ hostUserId: null, venueId: null })).resolves.toEqual(expected);
  });
});

describe('venuePricingInclusionDefaults', () => {
  it("tells any signed-in user Finance's defaults", async () => {
    await FinanceSettingsModel.create({ singleton_key: 'finance', venue_gst_inclusive: false, venue_commission_inclusive: true });
    await expect(Q.venuePricingInclusionDefaults(undefined, {}, ctx({ roles: ['USER'] }))).resolves.toEqual({
      gst_inclusive: false,
      commission_inclusive: true,
    });
  });

  it('refuses a caller who is not signed in', async () => {
    await expect(Q.venuePricingInclusionDefaults(undefined, {}, makeContext(null))).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });
});

describe("a host's own switches (myVenuePricingInclusion / setMyVenuePricingInclusion)", () => {
  it('starts following, saves what the host sends and leaves the other switch alone', async () => {
    const host = await seedUser();
    const me = ctx({ id: String(host._id), roles: ['HOST'] });
    const following = { venue_gst_inclusive: null, venue_commission_inclusive: null };

    await expect(Q.myVenuePricingInclusion(undefined, {}, me)).resolves.toEqual(following);
    await expect(M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: false } }, me)).resolves.toEqual({
      venue_gst_inclusive: false,
      venue_commission_inclusive: null,
    });
    await expect(M.setMyVenuePricingInclusion(undefined, { input: { venue_commission_inclusive: true } }, me)).resolves.toEqual({
      venue_gst_inclusive: false,
      venue_commission_inclusive: true,
    });
    await expect(Q.myVenuePricingInclusion(undefined, {}, me)).resolves.toEqual({ venue_gst_inclusive: false, venue_commission_inclusive: true });
    // null hands a switch back to the venue's, then Finance's.
    await M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: null, venue_commission_inclusive: null } }, me);
    expect(await storedFinance(host._id)).toMatchObject(following);
  });

  it('prices the host’s next offer by what they saved', async () => {
    const host = await seedUser();
    const venue = await seedVenue();
    const me = ctx({ id: String(host._id), roles: ['HOST'] });
    await M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: false, venue_commission_inclusive: false } }, me);
    await expect(resolvePricingInclusion({ hostUserId: host._id, venueId: venue._id })).resolves.toEqual(EXCLUSIVE);
  });

  it('records the change in the user change log as the host’s own', async () => {
    const host = await seedUser();
    const me = ctx({ id: String(host._id), roles: ['HOST'] });
    await requestIdentity.run({ user: { id: String(host._id) } }, () =>
      M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: false } }, me)
    );
    const rows = await logRows(host._id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      field: 'finance.venue_gst_inclusive',
      field_label: 'Offer Price Includes Venue GST',
      old_value: '',
      new_value: 'false',
      actor_type: 'USER',
    });
  });

  it('is for hosts only', async () => {
    const member = ctx({ roles: ['USER'] });
    await expect(Q.myVenuePricingInclusion(undefined, {}, member)).rejects.toMatchObject(FORBIDDEN);
    await expect(M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: true } }, member)).rejects.toMatchObject(FORBIDDEN);
    await expect(Q.myVenuePricingInclusion(undefined, {}, makeContext(null))).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });

  it('refuses an empty or malformed input and writes nothing', async () => {
    const host = await seedUser({ venue_gst_inclusive: true });
    const me = ctx({ id: String(host._id), roles: ['HOST'] });
    await expect(M.setMyVenuePricingInclusion(undefined, { input: {} }, me)).rejects.toMatchObject(BAD_INPUT);
    await expect(M.setMyVenuePricingInclusion(undefined, { input: { venue_gst_inclusive: 'no' } }, me)).rejects.toMatchObject(BAD_INPUT);
    expect((await storedFinance(host._id)).venue_gst_inclusive).toBe(true);
    expect(await logRows(host._id)).toHaveLength(0);
  });
});

describe("staff set a host's switches (setHostPricingInclusion)", () => {
  const set = (userId: unknown, user: TokenUser, input: Record<string, unknown> = { venue_commission_inclusive: false }) =>
    M.setHostPricingInclusion(undefined, { user_id: String(userId), input }, ctx(user));

  it.each(['SUPER_ADMIN', 'FINANCE_MANAGER', 'ONBOARDING_MANAGER'])('lets %s set any host’s switches', async (role) => {
    const host = await seedUser({}, 'Mumbai');
    await expect(set(host._id, { roles: [role] })).resolves.toEqual({ venue_gst_inclusive: null, venue_commission_inclusive: false });
    expect((await storedFinance(host._id)).venue_commission_inclusive).toBe(false);
  });

  it('lets a city admin set the switches of their own city’s hosts only', async () => {
    const puneHost = await seedUser({}, 'pune');
    const mumbaiHost = await seedUser({}, 'Mumbai');
    const puneAdmin = { roles: ['CITY_ADMIN'], assigned_city: 'Pune' };
    await expect(set(mumbaiHost._id, puneAdmin)).rejects.toMatchObject(FORBIDDEN);
    expect((await storedFinance(mumbaiHost._id)).venue_commission_inclusive).not.toBe(false);
    await expect(set(puneHost._id, puneAdmin)).resolves.toMatchObject({ venue_commission_inclusive: false });
  });

  it.each([['HOST'], ['USER'], ['ALL_HOSTS_ACCESS'], ['FINANCE_USER'], ['ZONAL_ADMIN']])('refuses %s', async (role) => {
    const host = await seedUser();
    await expect(set(host._id, { roles: [role] })).rejects.toMatchObject(FORBIDDEN);
    expect((await storedFinance(host._id)).venue_commission_inclusive).toBeNull();
  });

  it('refuses a malformed id, an unknown user and an empty input', async () => {
    const admin = { roles: ['SUPER_ADMIN'] };
    await expect(set('not-an-id', admin)).rejects.toMatchObject(BAD_INPUT);
    await expect(set(new Types.ObjectId(), admin)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const host = await seedUser();
    await expect(set(host._id, admin, {})).rejects.toMatchObject(BAD_INPUT);
  });

  it('records the change in the user change log as an admin’s, before-image first', async () => {
    const host = await seedUser({ venue_gst_inclusive: true });
    const staffId = new Types.ObjectId().toHexString();
    await requestIdentity.run({ user: { id: staffId } }, () =>
      set(host._id, { id: staffId, roles: ['FINANCE_MANAGER'] }, { venue_gst_inclusive: false, venue_commission_inclusive: true })
    );
    const rows = await logRows(host._id);
    expect(rows.map((r) => [r.field, r.old_value, r.new_value, r.actor_type])).toEqual([
      ['finance.venue_commission_inclusive', '', 'true', 'ADMIN'],
      ['finance.venue_gst_inclusive', 'true', 'false', 'ADMIN'],
    ]);
    expect(String(rows[0].actor_user_id)).toBe(staffId);
  });
});

describe("Finance's defaults through updateFinanceSettings", () => {
  const finance = () => ctx({ roles: ['FINANCE_MANAGER'] });
  const update = (input: Record<string, unknown>) => M.updateFinanceSettings(undefined, { input }, finance());
  const read = () => Q.financeSettings(undefined, {}, finance()) as Promise<{ venue_gst_inclusive: boolean; venue_commission_inclusive: boolean }>;

  it('reads Inclusive for both on a settings record written before the switches', async () => {
    await FinanceSettingsModel.collection.insertOne({ singleton_key: 'finance', updated_at: new Date() });
    await expect(read()).resolves.toMatchObject({ venue_gst_inclusive: true, venue_commission_inclusive: true });
  });

  it('saves each switch, reads it back, and leaves an omitted or null one as it was', async () => {
    await FinanceSettingsModel.create({ singleton_key: 'finance' });
    await expect(update({ venue_gst_inclusive: false, venue_commission_inclusive: false })).resolves.toMatchObject({
      venue_gst_inclusive: false,
      venue_commission_inclusive: false,
    });
    await expect(read()).resolves.toMatchObject({ venue_gst_inclusive: false, venue_commission_inclusive: false });
    await expect(resolvePricingInclusion({})).resolves.toEqual(EXCLUSIVE);

    await expect(update({ venue_commission_inclusive: true, venue_gst_inclusive: null })).resolves.toMatchObject({
      venue_gst_inclusive: false,
      venue_commission_inclusive: true,
    });
    const stored = await FinanceSettingsModel.findOne({ singleton_key: 'finance' }).lean();
    expect(stored).toMatchObject({ venue_gst_inclusive: false, venue_commission_inclusive: true });
    await expect(Q.venuePricingInclusionDefaults(undefined, {}, ctx({ roles: ['HOST'] }))).resolves.toEqual({
      gst_inclusive: false,
      commission_inclusive: true,
    });
  });

  it('refuses a city admin, as every platform-wide finance setting does', async () => {
    await FinanceSettingsModel.create({ singleton_key: 'finance' });
    await expect(
      M.updateFinanceSettings(undefined, { input: { venue_gst_inclusive: false } }, ctx({ roles: ['CITY_ADMIN'], assigned_city: 'Pune' }))
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(read()).resolves.toMatchObject({ venue_gst_inclusive: true });
  });
});
