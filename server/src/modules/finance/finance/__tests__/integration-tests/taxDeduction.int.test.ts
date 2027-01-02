jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { formatInTimeZone } from 'date-fns-tz';
import { Types, mongo } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { useReplicaSet } from '@test/replica-set';
import { UserModel } from '@modules/access/user/user.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { WalletModel, WalletTransactionModel } from '@modules/finance/wallet/wallet.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { FinanceSettingsModel } from '../../finance.model';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { paymentReleaseService as svc } from '../../paymentRelease.service';
import { TaxWithholdingLockModel } from '../../taxDeduction.model';
import { taxDeductionResolvers } from '../../taxDeduction.resolver';
import type { TaxDeductionSettingsInput } from '../../taxDeduction.settings';

/** TDS and TCS: off until Finance switches them on, then withheld once, at approval, and reported by month. */
useReplicaSet();

const as = (roles: string[]) => ({ user: { id: new Types.ObjectId().toHexString(), roles } }) as unknown as GraphQLContext;
const finance = as(['FINANCE_MANAGER']);
const reviewer = String(new Types.ObjectId());
const GSTIN = '27AAAAA0000A1Z5';
const CONFIRMED = 'CA A. Sharma, 2 Jan 2027';
const APPROVE = { status: 'APPROVED', approval_type: 'FULL' };
const PERSON = 'ABCPE1234F';
const thisMonth = () => formatInTimeZone(new Date(), 'Asia/Kolkata', 'yyyy-MM');

const update = (input: TaxDeductionSettingsInput, ctx: GraphQLContext = finance) =>
  taxDeductionResolvers.Mutation.updateTaxDeductionSettings(undefined, { input }, ctx);
const report = (month: string, ctx: GraphQLContext = finance) =>
  taxDeductionResolvers.Query.taxDeductionReport(undefined, { month }, ctx);
const reportFile = (month: string, ctx: GraphQLContext = finance) =>
  taxDeductionResolvers.Query.taxDeductionReportFile(undefined, { month }, ctx);

const registerDuncit = () =>
  FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    { $set: { business_gstin: GSTIN, business_tan: 'DELA12345B' } },
    { upsert: true }
  );

const switchOn = async (input: TaxDeductionSettingsInput = {}) => {
  await registerDuncit();
  return update({ tds_enabled: true, ca_confirmation: CONFIRMED, ...input });
};

let seq = 0;
const seedUser = () =>
  UserModel.create({ auth: { email: `tax${++seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Host' } });

const verifyPan = (userId: Types.ObjectId, pan: string) =>
  UserVerificationModel.collection.insertOne({ user_id: userId, type: 'PAN', status: 'APPROVED', pan_number: pan });

const seedPod = async (over: Record<string, unknown> = {}) => {
  const pod = await PodModel.create({
    pod_id: `pod-tax-${++seq}`,
    pod_title: 'Sunset Pod',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_date_time: new Date(Date.now() - 5 * 3600_000),
    pod_type: 'PAID',
    ...over,
  });
  return pod._id;
};

const seedRelease = async (over: Record<string, unknown>) => {
  const doc = await PaymentReleaseModel.create({
    release_id: `rel_tax${++seq}`,
    kind: 'HOST_PAYMENT',
    pod_id: over.pod_id ?? (await seedPod()),
    pod_title: 'Sunset Pod',
    beneficiary_name: 'Asha Host',
    beneficiary_email: 'asha@x.com',
    amount_requested: 1000,
    ...over,
  });
  return String(doc._id);
};

const releaseOf = (id: string) => PaymentReleaseModel.findById(id).lean().orFail();
const balanceOf = async (userId: Types.ObjectId) => (await WalletModel.findOne({ user_id: userId }))?.balance ?? 0;

/** Approve one host payout and answer the tax recorded on it. */
const payHost = async (userId: Types.ObjectId, amount: number) => {
  const id = await seedRelease({ host_user_id: userId, amount_requested: amount });
  await svc.review(id, APPROVE, reviewer);
  return { id, tax: (await releaseOf(id)).tax };
};

afterEach(() => jest.restoreAllMocks());

describe('TDS and TCS settings', () => {
  it('start with both taxes off, and a payout approved then is untouched', async () => {
    await expect(taxDeductionResolvers.Query.taxDeductionSettings(undefined, undefined, finance)).resolves.toMatchObject({
      tds_enabled: false,
      tcs_enabled: false,
      tds_rate_pct: 0.1,
      tcs_rate_pct: 0.5,
      tds_threshold: 500_000,
      has_tan: false,
      has_gstin: false,
    });
    const host = await seedUser();
    const { tax } = await payHost(host._id, 1000);
    expect(tax).toBeNull();
    expect(await balanceOf(host._id)).toBe(1000);
  });

  it('are changed by platform-wide Finance only', async () => {
    await expect(update({}, as(['HOST']))).rejects.toThrow();
    await expect(update({}, as(['FINANCE_USER']))).rejects.toThrow();
    await expect(update({}, as(['CITY_ADMIN']))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(taxDeductionResolvers.Query.taxDeductionSettings(undefined, undefined, as(['HOST']))).rejects.toThrow();
  });

  it('refuse to switch a tax on without a confirmation, a registration and a payout to tax', async () => {
    const field = (name: string) => ({ extensions: { code: 'BAD_USER_INPUT', field: name } });
    await expect(update({ tds_enabled: true })).rejects.toMatchObject(field('ca_confirmation'));
    await expect(update({ tds_enabled: true, ca_confirmation: CONFIRMED })).rejects.toMatchObject(field('tds_enabled'));
    await expect(update({ tcs_enabled: true, ca_confirmation: CONFIRMED })).rejects.toMatchObject(field('tcs_enabled'));
    await registerDuncit();
    await expect(update({ tds_enabled: true, ca_confirmation: CONFIRMED, tds_payout_kinds: [] })).rejects.toMatchObject(
      field('tds_payout_kinds')
    );
    await expect(update({ tcs_enabled: true, ca_confirmation: CONFIRMED, tcs_payout_kinds: [] })).rejects.toMatchObject(
      field('tcs_payout_kinds')
    );
  });

  it('refuse figures outside their bounds and unknown choices', async () => {
    await expect(update({ tds_rate_pct: 5.01 })).rejects.toThrow('tds_rate_pct must be from 0 to 5');
    await expect(update({ tds_no_pan_rate_pct: -1 })).rejects.toThrow('tds_no_pan_rate_pct');
    await expect(update({ tds_threshold: Number.NaN })).rejects.toThrow('tds_threshold');
    await expect(update({ tcs_rate_pct: 3 })).rejects.toThrow('tcs_rate_pct');
    await expect(update({ ca_confirmation: 'x'.repeat(301) })).rejects.toThrow('at most 300');
    await expect(update({ host_base: 'OTHER' as never })).rejects.toThrow('Choose what a host is taxed on');
    await expect(update({ tds_payout_kinds: ['CLUB_ADMIN' as never] })).rejects.toThrow('Only host, venue and seller');
  });

  it('save only what is sent and log who changed it from what', async () => {
    const info = jest.spyOn(logs.server, 'info');
    const saved = await switchOn({ tds_rate_pct: 1, tds_threshold: null });
    expect(saved).toMatchObject({ tds_enabled: true, tds_rate_pct: 1, tds_threshold: 500_000, has_tan: true });
    expect(info).toHaveBeenCalledWith(
      'finance-settings',
      'taxDeductions',
      expect.objectContaining({
        actorId: expect.any(String),
        before: expect.objectContaining({ tds_enabled: false }),
        after: expect.objectContaining({ tds_enabled: true }),
      })
    );
  });
});

describe('withholding at approval', () => {
  it('takes the no-PAN rate once, credits the rest and records why', async () => {
    await switchOn();
    const host = await seedUser();
    const { id, tax } = await payHost(host._id, 1000);

    expect(tax).toMatchObject({ payee_pan: '', tds_status: 'DEDUCTED', tds_rate_pct: 5, tds_amount: 50, total_amount: 50, tcs_status: 'NOT_APPLICABLE' });
    expect(await balanceOf(host._id)).toBe(950);
    await expect(svc.review(id, APPROVE, reviewer)).rejects.toThrow('Only pending requests can be reviewed');
    expect(await WalletTransactionModel.countDocuments({ user_id: host._id })).toBe(1);
  });

  it('records nothing and credits in full while the payout kind is not chosen', async () => {
    await switchOn({ tds_payout_kinds: ['VENUE_BILLING'] });
    const host = await seedUser();
    const { tax } = await payHost(host._id, 1000);
    expect(tax).toBeNull();
    expect(await balanceOf(host._id)).toBe(1000);
  });

  it('waits for an individual to cross the threshold, then catches the earlier sales up once', async () => {
    await switchOn({ tds_threshold: 1500 });
    const host = await seedUser();
    await verifyPan(host._id, PERSON);

    expect((await payHost(host._id, 1000)).tax).toMatchObject({ tds_status: 'BELOW_THRESHOLD', tds_amount: 0, pan_source: 'VERIFICATION' });
    expect((await payHost(host._id, 1000)).tax).toMatchObject({ tds_status: 'DEDUCTED', tds_amount: 2 });
    expect((await payHost(host._id, 1000)).tax).toMatchObject({ tds_amount: 1 });
    expect(await balanceOf(host._id)).toBe(2997);
  });

  it('never takes more than is being paid, and carries the shortfall to the next payout', async () => {
    await switchOn({ tds_rate_pct: 5, tds_threshold: 100_000 });
    const host = await seedUser();
    await verifyPan(host._id, PERSON);
    await payHost(host._id, 100_000);

    expect((await payHost(host._id, 100)).tax).toMatchObject({ tds_due_amount: 5005, tds_amount: 100, total_amount: 100 });
    expect(await balanceOf(host._id)).toBe(100_000);
    expect((await payHost(host._id, 10_000)).tax).toMatchObject({ tds_due_amount: 500, tds_amount: 5405 });
    expect(await balanceOf(host._id)).toBe(104_595);
  });

  it('records the same figures when two payouts of one payee are approved at once', async () => {
    await switchOn({ tds_threshold: 1500 });
    const host = await seedUser();
    await verifyPan(host._id, PERSON);
    const ids = [await seedRelease({ host_user_id: host._id }), await seedRelease({ host_user_id: host._id })];

    await Promise.all(ids.map((id) => svc.review(id, APPROVE, reviewer)));

    const amounts = await Promise.all(ids.map(async (id) => (await releaseOf(id)).tax?.tds_amount));
    expect(amounts.sort()).toEqual([0, 2]);
    expect(await balanceOf(host._id)).toBe(1998);
  });

  it("runs the approval again when another one inserted the payee's row first", async () => {
    await switchOn();
    const host = await seedUser();
    const lock = jest.spyOn(TaxWithholdingLockModel, 'updateOne').mockImplementationOnce(() => {
      throw new mongo.MongoServerError({ message: 'E11000 duplicate key error', code: 11000 });
    });

    const { tax } = await payHost(host._id, 1000);

    expect(lock).toHaveBeenCalledTimes(2);
    expect(tax).toMatchObject({ tds_status: 'DEDUCTED', tds_amount: 50 });
    expect(await balanceOf(host._id)).toBe(950);
    expect(await WalletTransactionModel.countDocuments({ user_id: host._id })).toBe(1);
  });

  it('leaves the payout pending when the payee row cannot be written for another reason', async () => {
    await switchOn();
    const host = await seedUser();
    jest.spyOn(TaxWithholdingLockModel, 'updateOne').mockImplementationOnce(() => {
      throw new mongo.MongoServerError({ message: 'not primary', code: 10107 });
    });
    const id = await seedRelease({ host_user_id: host._id });

    await expect(svc.review(id, APPROVE, reviewer)).rejects.toThrow('not primary');

    expect((await releaseOf(id)).status).toBe('PENDING');
    expect(await balanceOf(host._id)).toBe(0);
  });

  it('charges a registered venue on its sale without its own GST, both taxes', async () => {
    await switchOn({ tcs_enabled: true });
    const owner = await seedUser();
    const venue = await VenueModel.collection.insertOne({ owner_user_id: owner._id, venue_name: 'Cafe', gstin: GSTIN });
    const slot = await VenueSlotModel.collection.insertOne({ price_snapshot: { gst_pct: 18 } });
    const pod = await seedPod({ venue_slot_id: slot.insertedId });
    const id = await seedRelease({ kind: 'VENUE_BILLING', venue_id: venue.insertedId, pod_id: pod, amount_requested: 1180 });

    await svc.review(id, APPROVE, reviewer);

    expect((await releaseOf(id)).tax).toMatchObject({
      payee_pan: 'AAAAA0000A',
      pan_source: 'GSTIN',
      payee_gstin: GSTIN,
      gross_amount: 1180,
      gst_excluded_amount: 180,
      taxable_amount: 1000,
      tds_amount: 1,
      tcs_status: 'COLLECTED',
      tcs_amount: 5,
    });
    expect(await balanceOf(owner._id)).toBe(1174);
  });

  it('collects no TCS from a composition venue, nor from a host with no GSTIN', async () => {
    await switchOn({ tcs_enabled: true });
    const owner = await seedUser();
    const venue = await VenueModel.collection.insertOne({
      owner_user_id: owner._id,
      venue_name: 'Cafe',
      gstin: GSTIN,
      pan: 'AAACA1234B',
      tax_profile: { registration: 'COMPOSITION' },
    });
    const id = await seedRelease({ kind: 'VENUE_BILLING', venue_id: venue.insertedId });
    await svc.review(id, APPROVE, reviewer);
    expect((await releaseOf(id)).tax).toMatchObject({ pan_source: 'VENUE', tcs_status: 'COMPOSITION', tcs_amount: 0, gst_excluded_amount: 0 });

    const host = await seedUser();
    expect((await payHost(host._id, 1000)).tax).toMatchObject({ tcs_status: 'PAYEE_NOT_REGISTERED', tcs_amount: 0 });
  });

  it("charges a seller on what buyers paid for the goods, without the GST at each product's rate", async () => {
    await switchOn({ tcs_enabled: true });
    const seller = await seedUser();
    await EcommBrandModel.collection.insertOne({ owner_user_id: seller._id, gstin: GSTIN, pan: 'AAACA1234B' });
    const product = await InventoryProductModel.collection.insertOne({ listing_submitted_by_id: String(seller._id), hsn_code: '950300' });
    const pod = await seedPod();
    await ProductOrderModel.collection.insertOne({
      pod_id: pod,
      line_items: [
        { product_id: product.insertedId, gross: 1050 },
        { product_id: new Types.ObjectId(), gross: 500 },
      ],
    });
    const id = await seedRelease({ kind: 'ECOMM_PAYMENT', host_user_id: seller._id, pod_id: pod, amount_requested: 945, sale_gross_amount: 1050 });

    await svc.review(id, APPROVE, reviewer);

    expect((await releaseOf(id)).tax).toMatchObject({
      pan_source: 'BRAND',
      gross_amount: 1050,
      gst_excluded_amount: 50,
      taxable_amount: 1000,
      tds_amount: 1,
      tcs_amount: 5,
    });
    expect(await balanceOf(seller._id)).toBe(939);
  });
});

describe('the monthly report', () => {
  it('lists what was recorded with masked PANs, totals it, and gives the whole PAN only in the file', async () => {
    await switchOn();
    const host = await seedUser();
    await verifyPan(host._id, 'AAACA1234B');
    await payHost(host._id, 1000);
    await payHost(host._id, 500);

    const month = await report(thisMonth());

    expect(month).toMatchObject({ month: thisMonth(), gross_total: 1500, taxable_total: 1500, tds_total: 1.5, tcs_total: 0 });
    expect(month.rows.map((row) => row.payee_pan)).toEqual(['XXXXX1234X', 'XXXXX1234X']);
    expect(month.rows.map((row) => row.net_paid)).toEqual([999, 499.5]);

    const file = await reportFile(thisMonth());
    const csv = Buffer.from(file.content_base64, 'base64').toString('utf8');
    expect(file).toMatchObject({ filename: `tds-tcs-${thisMonth()}.csv`, mime: 'text/csv;charset=utf-8' });
    expect(csv.startsWith('\uFEFFRelease,Approved on,')).toBe(true);
    expect(csv).toContain('AAACA1234B');
    expect(csv.trimEnd().split('\r\n')).toHaveLength(3);
    expect(await report('2000-01')).toMatchObject({ rows: [], tds_total: 0 });
  });

  it('is for platform-wide Finance, and needs a real month', async () => {
    await expect(report(thisMonth(), as(['HOST']))).rejects.toThrow();
    await expect(report(thisMonth(), as(['CITY_ADMIN']))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(reportFile(thisMonth(), as(['CITY_ADMIN']))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(report('2026-13')).rejects.toMatchObject({ extensions: { field: 'month' } });
    await expect(report(thisMonth(), as(['FINANCE_USER']))).resolves.toMatchObject({ rows: [] });
  });
});
