/** The two commission rates, and the one-off that gave onboarded hosts the second. */
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { FinanceSettingsModel, getFinanceSettings } from '@modules/finance/finance/finance.model';
import { HostModel } from '@modules/venues/host/host.model';
import { backfillOwnVenueRates } from '../../hostVenue.rates.migration';
import { hostVenueOptions, ownVenueCommissionFor } from '../../hostVenue.rates';
import { hostVenueResolvers } from '../../hostVenue.resolver';
import { seedHost } from './hostVenue.fixture';

const setDefault = async (pct: number | null) => {
  await getFinanceSettings();
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { default_own_venue_commission_pct: pct } });
};

describe('external venue commission', () => {
  it('is not offered until a rate is configured, then follows the host before the platform', async () => {
    const hostId = await seedHost();
    await setDefault(null);
    await expect(hostVenueOptions(hostId)).resolves.toMatchObject({ own_venue_enabled: false, own_venue_commission_pct: null });
    await setDefault(22);
    await expect(ownVenueCommissionFor(hostId)).resolves.toBe(22);
    const own = await seedHost({ own_venue_commission_pct: 0 });
    await expect(ownVenueCommissionFor(own)).resolves.toBe(0);
    await expect(hostVenueResolvers.Query.hostVenueOptions(null, null, makeContext({ id: own }))).resolves.toMatchObject({
      own_venue_enabled: true,
      own_venue_commission_pct: 0,
      max_images: 6,
    });
  });

  it('backfills approved hosts with today’s rate once, leaving saved rates alone', async () => {
    const plain = await seedHost({ host_commission_pct: 12 });
    const saved = await seedHost({ host_commission_pct: 12, own_venue_commission_pct: 30 });
    const pending = await seedHost({ host_commission_pct: 12 });
    await HostModel.collection.insertMany([
      { user_id: (await UserModel.findById(plain))!._id, status: 'APPROVED' },
      { user_id: (await UserModel.findById(saved))!._id, status: 'APPROVED' },
      { user_id: (await UserModel.findById(pending))!._id, status: 'PENDING' },
    ]);

    await expect(backfillOwnVenueRates()).resolves.toEqual({ skipped: false, updated: 1 });
    const rateOf = async (id: string) =>
      (await UserModel.findById(id).select('finance.own_venue_commission_pct').lean())?.finance?.own_venue_commission_pct ?? null;
    await expect(rateOf(plain)).resolves.toBe(12);
    await expect(rateOf(saved)).resolves.toBe(30);
    await expect(rateOf(pending)).resolves.toBeNull();
    await expect(backfillOwnVenueRates()).resolves.toEqual({ skipped: true, updated: 0 });
  });

  it('gives a host on the platform default that rate, and never writes over one saved while it runs', async () => {
    const onDefault = await seedHost();
    const raced = await seedHost({ host_commission_pct: 12 });
    await HostModel.collection.insertMany([
      { user_id: (await UserModel.findById(onDefault))!._id, status: 'APPROVED' },
      { user_id: (await UserModel.findById(raced))!._id, status: 'APPROVED' },
    ]);
    const { default_host_commission_pct: platformRate } = await getFinanceSettings();
    const write = UserModel.findOneAndUpdate.bind(UserModel);
    // The raced host's rate was saved between the read and the conditional write.
    jest.spyOn(UserModel, 'findOneAndUpdate').mockImplementation(((filter: { _id: unknown }, update: object) =>
      String(filter._id) === raced ? Promise.resolve(null) : write(filter as never, update as never)) as never);

    await expect(backfillOwnVenueRates()).resolves.toEqual({ skipped: false, updated: 1 });
    jest.restoreAllMocks();

    await expect(UserModel.findById(onDefault).lean()).resolves.toMatchObject({
      finance: { own_venue_commission_pct: platformRate },
    });
    expect((await UserModel.findById(raced).lean())?.finance?.own_venue_commission_pct ?? null).toBeNull();
  });
});
