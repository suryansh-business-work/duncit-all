import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { computeQuote } from '@modules/finance/payment/payment.service';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { FinanceSettingsModel, getFinanceSettings } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import { getEffectiveFoodTaxDefaults } from '../../foodTaxDefaults';
import { podGstPct, type GstSetupInput } from '../../gstSetup';

/**
 * Finance → GST & tax: who may read and change it, what it refuses, that only
 * what is sent changes, and that nothing changes a bill until a switch is on.
 */
const as = (roles: string[]) => ({ user: { id: new Types.ObjectId().toHexString(), roles } }) as unknown as GraphQLContext;
const finance = as(['FINANCE_MANAGER']);
const GSTIN = '27AAAAA0000A1Z5';

const read = (ctx: GraphQLContext = finance) => financeResolvers.Query.gstSetup(undefined, undefined, ctx);
const update = (input: GstSetupInput, ctx: GraphQLContext = finance) =>
  financeResolvers.Mutation.updateGstSetup(undefined, { input }, ctx);
const typeOf = (setup: Awaited<ReturnType<typeof read>>, type: string) => setup.types.find((t) => t.type === type);

const seedSettings = (extra: Record<string, unknown> = {}) =>
  FinanceSettingsModel.collection.insertOne({ singleton_key: 'finance', gst_pct: 18, business_gstin: '', updated_at: new Date(), ...extra });

const category = (name: string) =>
  CategoryModel.collection.insertOne({ name, slug: name.toLowerCase() }).then((r) => String(r.insertedId));

describe('GST & tax setup', () => {
  it('opens empty, with every switch off and no commission SAC', async () => {
    const setup = await read();
    expect(setup).toMatchObject({ legal_name: '', gstin: '', tan: '', address: '', event_rates: [] });
    expect(setup.types).toHaveLength(6);
    expect(setup.types.every((t) => !t.enabled)).toBe(true);
    expect(typeOf(setup, 'PLATFORM_COMMISSION')?.applied).toBe(true);
    expect(setup.commission_sac).toBe('');
    expect(typeOf(setup, 'POD_BOOKING')).toMatchObject({ rate: 18, applied: true });
    expect(setup.shop_rates).toContainEqual({ category_id: '', label: 'Toys (not electronic)', code: '9503', rate: 5 });
  });

  it('reads a settings record written before the setup existed, changing no bill', async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN });
    expect(await read()).toMatchObject({ registered: true, gstin: GSTIN });
    expect(await computeQuote(1180)).toMatchObject({ gst_pct: 18, gst_amount: 180 });
  });

  it('is read and changed by finance roles only', async () => {
    await expect(read(as(['HOST']))).rejects.toThrow();
    await expect(update({ tan: '' }, as(['HOST']))).rejects.toThrow();
    await expect(update({ tan: '' }, as(['FINANCE_USER']))).rejects.toThrow();
    await expect(update({ tan: '' }, { user: null } as unknown as GraphQLContext)).rejects.toThrow();
  });

  it('saves the tax identity, upper-casing GSTIN and TAN, and logs who changed it from what', async () => {
    const info = jest.spyOn(logs.server, 'info');
    const saved = await update({ legal_name: ' Duncit Private Limited ', gstin: ' 27aaaaa0000a1z5 ', tan: 'dela12345b', address: ' Lucknow ' });
    expect(saved).toMatchObject({ legal_name: 'Duncit Private Limited', gstin: GSTIN, tan: 'DELA12345B', address: 'Lucknow' });
    expect(info).toHaveBeenCalledWith(
      'finance-settings',
      'gstSetup',
      expect.objectContaining({
        actorId: finance.user!.id,
        before: expect.objectContaining({ tan: '' }),
        after: expect.objectContaining({ tan: 'DELA12345B' }),
      })
    );
    info.mockRestore();
    // Every identity field is optional: each can be emptied again.
    expect(await update({ legal_name: '', gstin: '', tan: '', address: '' })).toMatchObject({ legal_name: '', gstin: '', tan: '', address: '' });
  });

  it('refuses a malformed TAN or GSTIN, over-long text and removing the GSTIN while registered', async () => {
    await expect(update({ tan: 'ABCDE1234F' })).rejects.toThrow('Enter a valid 10-character TAN');
    await expect(update({ gstin: '27AAAAA' })).rejects.toThrow('Enter a valid 15-character GSTIN');
    await expect(update({ legal_name: 'x'.repeat(201) })).rejects.toThrow('legal_name must be at most 200 characters');
    await expect(update({ address: 'x'.repeat(501) })).rejects.toThrow('address must be at most 500 characters');
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { gst_registered: true, business_gstin: GSTIN } });
    await expect(update({ gstin: '' })).rejects.toThrow('Turn off GST registration before removing the GSTIN');
  });

  it('changes only the type sent and applies it to new bills once on', async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN });
    await update({ types: [{ type: 'VENUE_RENT', enabled: true, rate: 12 }] });
    const saved = await update({ types: [{ type: 'POD_BOOKING', enabled: true, rate: 5 }] });
    expect(typeOf(saved, 'POD_BOOKING')).toMatchObject({ enabled: true, rate: 5 });
    expect(typeOf(saved, 'VENUE_RENT')).toMatchObject({ enabled: true, rate: 12 });
    expect(await podGstPct({})).toBe(5);
    // A checkout without its own rate keeps the registration's.
    expect(await computeQuote(1180)).toMatchObject({ gst_pct: 18 });
  });

  it('refuses an unknown type and a rate out of range', async () => {
    await expect(update({ types: [{ type: 'TIPS', enabled: true, rate: 5 }] })).rejects.toThrow('Unknown payment type');
    for (const rate of [-1, 51, Number.NaN, '5' as unknown as number]) {
      await expect(update({ types: [{ type: 'POD_BOOKING', enabled: true, rate }] })).rejects.toThrow('GST must be a percent from 0 to 50');
    }
    for (const rate of [2.5, 40]) {
      await expect(update({ types: [{ type: 'RESTAURANT_ORDER', enabled: true, rate }] })).rejects.toThrow(
        'Restaurant GST must be a whole number from 0 to 28'
      );
    }
    const saved = await update({ types: [{ type: 'RESTAURANT_ORDER', enabled: true, rate: 5 }] });
    expect(typeOf(saved, 'RESTAURANT_ORDER')).toMatchObject({ enabled: true, rate: 5 });
    // Food Menu Defaults still shows what was saved there, not the override.
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { food_gst_pct: 12 } });
    expect(await financeResolvers.Query.foodTaxDefaults(undefined, undefined, finance)).toMatchObject({ gst_pct: 12 });
    expect(await getEffectiveFoodTaxDefaults()).toMatchObject({ gst_pct: 5 });
  });

  it("prices a pod at its event category's rate, most specific first", async () => {
    await seedSettings({ gst_registered: true, business_gstin: GSTIN });
    const food = await category('Food');
    const dining = await category('Dining');
    await update({
      types: [{ type: 'POD_BOOKING', enabled: true, rate: 18 }],
      event_rates: [
        { category_id: food, label: 'Food', code: '996331', rate: 5 },
        { category_id: dining, label: 'Dining', rate: 3 },
      ],
    });
    const club = await ClubModel.collection.insertOne({
      category_id: new Types.ObjectId(dining),
      super_category_id: new Types.ObjectId(food),
      club_name: 'Supper',
    });
    expect(await podGstPct({ club_id: club.insertedId })).toBe(3);
    expect(await podGstPct({ club_id: new Types.ObjectId() })).toBe(18);
    expect(await podGstPct({})).toBe(18);
  });

  it('reads no club while the booking type is off or no category has its own rate', async () => {
    const find = jest.spyOn(ClubModel, 'findById');
    expect(await podGstPct({ club_id: new Types.ObjectId() })).toBe(18);
    await update({ types: [{ type: 'POD_BOOKING', enabled: true, rate: 5 }] });
    expect(await podGstPct({ club_id: new Types.ObjectId() })).toBe(5);
    expect(find).not.toHaveBeenCalled();
    find.mockRestore();
  });

  it('refuses event rows with no name, no real category, a repeat or a bad SAC', async () => {
    const food = await category('Food');
    const row = { category_id: food, label: 'Food', rate: 5 };
    const refusals: [GstSetupInput['event_rates'], string][] = [
      [[{ ...row, label: '  ' }], 'Name every category'],
      [[{ ...row, label: 'x'.repeat(81) }], 'event_rates must be at most 80 characters'],
      [[{ ...row, category_id: 'food' }], 'Choose an event category for every row'],
      [[{ ...row, category_id: null }], 'Choose an event category for every row'],
      [[row, row], 'Each event category can have one rate'],
      [[{ ...row, code: '2309' }], 'A SAC is 6 digits starting 99'],
      [[{ ...row, category_id: new Types.ObjectId().toHexString() }], 'That event category no longer exists'],
      [[{ ...row, rate: 60 }], 'GST must be a percent from 0 to 50'],
      [Array.from({ length: 201 }, () => row), 'At most 200 categories'],
    ];
    for (const [event_rates, message] of refusals) await expect(update({ event_rates })).rejects.toThrow(message);
  });

  it('replaces the shop list, matched by HSN, and refuses a missing or repeated code', async () => {
    const saved = await update({ shop_rates: [{ category_id: 'ignored', label: ' Treats ', code: ' 2309 ', rate: 18 }] });
    expect(saved.shop_rates).toEqual([{ category_id: '', label: 'Treats', code: '2309', rate: 18 }]);
    expect((await update({ shop_rates: [] })).shop_rates).toEqual([]);
    const row = { label: 'Treats', code: '2309', rate: 18 };
    await expect(update({ shop_rates: [{ ...row, code: '23' }] })).rejects.toThrow('Enter an HSN code of 4 to 8 digits');
    await expect(update({ shop_rates: [{ ...row, code: null }] })).rejects.toThrow('Enter an HSN code of 4 to 8 digits');
    await expect(update({ shop_rates: [row, row] })).rejects.toThrow('Each HSN code can have one rate');
    await expect(update({ shop_rates: Array.from({ length: 201 }, () => row) })).rejects.toThrow('At most 200 categories');
  });

  it('stores the slabs sorted and once each, and refuses none, too many or out of range', async () => {
    expect((await update({ valid_slabs: [18, 0, 5, 18] })).valid_slabs).toEqual([0, 5, 18]);
    await expect(update({ valid_slabs: [] })).rejects.toThrow('Enter 1 to 20 GST slabs');
    await expect(update({ valid_slabs: Array.from({ length: 21 }, (_, i) => i) })).rejects.toThrow('Enter 1 to 20 GST slabs');
    await expect(update({ valid_slabs: [-5] })).rejects.toThrow('GST must be a percent from 0 to 50');
  });

  it('saves the commission SAC, keeps it through other saves, and clears it when sent empty', async () => {
    expect((await update({ commission_sac: ' 998599 ' })).commission_sac).toBe('998599');
    expect((await update({ legal_name: 'Duncit' })).commission_sac).toBe('998599');
    await expect(update({ commission_sac: '2309' })).rejects.toThrow('A SAC is 6 digits starting 99');
    expect((await read()).commission_sac).toBe('998599');
    expect((await update({ commission_sac: '' })).commission_sac).toBe('');
  });

  it('keeps commission GST inside until Finance charges it on top, and audits the change', async () => {
    const info = jest.spyOn(logs.server, 'info');
    expect((await read()).commission_gst_on_top).toBe(false);

    expect((await update({ commission_gst_on_top: true })).commission_gst_on_top).toBe(true);
    expect((await update({ legal_name: 'Duncit' })).commission_gst_on_top).toBe(true);
    expect((await update({ commission_gst_on_top: null })).commission_gst_on_top).toBe(true);
    expect((await update({ commission_gst_on_top: false })).commission_gst_on_top).toBe(false);

    expect(info).toHaveBeenCalledWith(
      'finance-settings',
      'gstSetup',
      expect.objectContaining({
        before: expect.objectContaining({ commission_gst_on_top: false }),
        after: expect.objectContaining({ commission_gst_on_top: true }),
      })
    );
    info.mockRestore();
  });

  it('leaves the rest of the finance settings alone', async () => {
    const before = await getFinanceSettings();
    await update({ legal_name: 'Duncit' });
    const after = await getFinanceSettings();
    expect(after.platform_fee_pct).toBe(before.platform_fee_pct);
    expect(after.business_name).toBe(before.business_name);
  });
});

describe('the specified premises rule', () => {
  it('opens on Rs 7,500 and 18%, saves what Finance sets and keeps it through other saves', async () => {
    expect((await read()).specified_premises).toEqual({ tariff_threshold: 7500, restaurant_rate: 18 });
    const saved = await update({ specified_premises: { tariff_threshold: 9000, restaurant_rate: 12 } });
    expect(saved.specified_premises).toEqual({ tariff_threshold: 9000, restaurant_rate: 12 });
    expect((await update({ legal_name: 'Duncit' })).specified_premises).toEqual({ tariff_threshold: 9000, restaurant_rate: 12 });
  });

  it.each([0, -1, 10_000_001, Number.NaN])('refuses a threshold of %s', async (tariff_threshold) => {
    await expect(update({ specified_premises: { tariff_threshold, restaurant_rate: 18 } })).rejects.toThrow(
      'Enter a room rate from 1 to 10000000'
    );
    expect((await read()).specified_premises.tariff_threshold).toBe(7500);
  });

  it('refuses a rate a food bill cannot carry', async () => {
    await expect(update({ specified_premises: { tariff_threshold: 7500, restaurant_rate: 12.5 } })).rejects.toThrow();
    expect((await read()).specified_premises.restaurant_rate).toBe(18);
  });
});
