jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { FINANCE_READER } from '@middleware/rbac';
import { logs } from '@observability/log';
import { useReplicaSet } from '@test/replica-set';
import { capturePdfText } from '@test/pdf-text';
import { UserModel } from '@modules/access/user/user.model';
import { WalletModel } from '@modules/finance/wallet/wallet.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodShopReturnModel } from '@modules/commerce/podShopReturn/podShopReturn.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { issueCommissionInvoice } from '../../commissionInvoice.service';
import { releasePayout } from '../../payoutStatement';
import { FinanceSettingsModel } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { paymentReleaseService as svc } from '../../paymentRelease.service';

/**
 * Duncit's commission tax invoice on a seller payout: nothing until Finance sets
 * it up, then numbered once at approval from the commission on the release, and
 * read only by Finance and the seller it is billed to.
 */
useReplicaSet();

const as = (roles: string[], id = new Types.ObjectId().toHexString()) =>
  ({ user: { id, roles } }) as unknown as GraphQLContext;
const finance = as(['FINANCE_MANAGER']);
const reviewer = String(new Types.ObjectId());
const DUNCIT_GSTIN = '27AAAAA0000A1Z5';
const APPROVE = { status: 'APPROVED', approval_type: 'FULL' };
const NOT_FOUND = { extensions: { code: 'NOT_FOUND' } };

let seq = 0;

const setUp = (over: Record<string, unknown> = {}) =>
  FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    {
      $set: {
        gst_registered: true,
        business_gstin: DUNCIT_GSTIN,
        business_legal_name: 'Duncit Private Limited',
        business_address: 'Mumbai',
        currency_symbol: '$',
        'gst_setup.types.platform_commission': { enabled: true, rate: 18 },
        'gst_setup.commission_sac': '998599',
        ...over,
      },
    },
    { upsert: true }
  );

const seedSeller = () =>
  UserModel.create({ auth: { email: `commission${++seq}@x.com` }, profile: { first_name: 'Sel', last_name: 'Ler' } });

const seedBrand = (ownerId: Types.ObjectId, over: Record<string, unknown> = {}) =>
  EcommBrandModel.create({ owner_user_id: ownerId, brand_name: `Brand ${++seq}`, ...over });

const seedProduct = (sellerId: Types.ObjectId, brandId: unknown = null) =>
  InventoryProductModel.create({
    product_name: `Toy ${++seq}`,
    sku: `SKU-COM-${seq}`,
    unit_cost: 100,
    brand_id: brandId,
    listing_submitted_by_id: String(sellerId),
  });

type Product = Awaited<ReturnType<typeof seedProduct>>;

/** A pod whose shop sold the products, delivered long enough ago that no return window is open. */
async function seedPod(products: Product[]) {
  const pod = await PodModel.create({
    pod_id: `pod-com-${++seq}`,
    pod_title: 'Dog Park Pod',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_date_time: new Date(Date.now() - 5 * 3600_000),
    pod_type: 'PAID',
  });
  const items = products.map((p) => ({
    product_id: p._id,
    name: p.product_name,
    qty: 1,
    unit_cost: 100,
    gross: 100,
    return_window_days: 0,
  }));
  await ProductOrderModel.create({
    order_no: `ORD-COM-${++seq}`,
    buyer_id: new Types.ObjectId(),
    payment_id: new Types.ObjectId(),
    pod_id: pod._id,
    items_total: 100 * items.length,
    total: 100 * items.length,
    fulfilment_method: 'SHIP',
    fulfilment_status: 'DELIVERED',
    delivered_at: new Date(Date.now() - 30 * 86_400_000),
    line_items: items,
  });
  return pod._id;
}

/** A seller's payout on a Rs 1180 sale: Duncit kept 118, the seller asks for 1062. */
const seedRelease = async (podId: unknown, sellerId: Types.ObjectId, over: Record<string, unknown> = {}) => {
  const doc = await PaymentReleaseModel.create({
    release_id: `rel_com${++seq}`,
    kind: 'ECOMM_PAYMENT',
    pod_id: podId,
    pod_title: 'Dog Park Pod',
    host_user_id: sellerId,
    beneficiary_name: 'Sel Ler',
    beneficiary_email: 'seller@x.com',
    amount_requested: 1062,
    sale_gross_amount: 1180,
    sale_commission_amount: 118,
    ...over,
  });
  return String(doc._id);
};

/** One seller with one brand selling one product on one pod, and the payout for it. */
async function seedStall(brand: Record<string, unknown> | null = {}, release: Record<string, unknown> = {}) {
  const seller = await seedSeller();
  const owned = brand ? await seedBrand(seller._id, brand) : null;
  const product = await seedProduct(seller._id, owned?._id);
  const podId = await seedPod([product]);
  return { seller, podId, releaseId: await seedRelease(podId, seller._id, release) };
}

const invoiceOf = async (id: string) => (await PaymentReleaseModel.findById(id).lean().orFail()).commission_invoice;
const approve = (id: string) => svc.review(id, APPROVE, reviewer);
const counter = async () => (await FinanceSettingsModel.findOne().lean())?.invoice_counter ?? 0;
const download = (releaseDocId: string, ctx: GraphQLContext = finance) =>
  financeResolvers.Query.commissionInvoiceFile(undefined, { release_doc_id: releaseDocId }, ctx);

afterEach(() => jest.restoreAllMocks());

describe('issuing the commission invoice', () => {
  it('numbers it at approval from the recorded commission, GST inside, without changing the payout', async () => {
    await setUp();
    const { seller, releaseId } = await seedStall({
      registered_business_name: 'Acme Toys LLP',
      gstin: ' 27bbbbb0000b1z5 ',
      address_line1: '4 Hill Road',
      city: 'Pune',
      state: 'Maharashtra',
      postal_code: '411001',
    });

    const paid = await approve(releaseId);

    const invoice = await invoiceOf(releaseId);
    expect(invoice).toMatchObject({
      invoice_no: expect.stringMatching(/^DUN\/\d{4}\/000001$/),
      supplier: { name: 'Duncit Private Limited', address: 'Mumbai', gstin: DUNCIT_GSTIN },
      recipient: { name: 'Acme Toys LLP', address: '4 Hill Road, Pune, Maharashtra, 411001', gstin: '27BBBBB0000B1Z5' },
      sac: '998599',
      gst_pct: 18,
      place_of_supply: '27',
      total_amount: 118,
      taxable_amount: 100,
      gst_amount: 18,
    });
    expect(paid).toMatchObject({ commission_invoice_no: invoice?.invoice_no, approved_amount: 1062 });
    expect((await WalletModel.findOne({ user_id: seller._id }).lean())?.balance).toBe(1062);
  });

  it('is issued once: a second pass keeps the number and steps no counter', async () => {
    await setUp();
    const { releaseId } = await seedStall();
    await approve(releaseId);
    const first = await invoiceOf(releaseId);

    const again = await issueCommissionInvoice(await PaymentReleaseModel.findById(releaseId).orFail(), undefined);

    expect(again.commission_invoice?.invoice_no).toBe(first?.invoice_no);
    expect(await counter()).toBe(1);
    await expect(approve(releaseId)).rejects.toThrow('Only pending requests can be reviewed');
  });

  it('works a release raised before commission was recorded from its sale less what it asked', async () => {
    await setUp();
    const { releaseId } = await seedStall({}, { sale_commission_amount: null });

    await approve(releaseId);

    expect(await invoiceOf(releaseId)).toMatchObject({ total_amount: 118, gst_amount: 18 });
  });

  it('records the commission on the kept goods when some went back before approval', async () => {
    await setUp();
    const seller = await seedSeller();
    const [kept, returned] = [await seedProduct(seller._id), await seedProduct(seller._id)];
    const podId = await seedPod([kept, returned]);
    await PodModel.updateOne(
      { _id: podId },
      {
        $set: {
          product_requests: [kept, returned].map((p) => ({
            product_id: p._id,
            product_name: p.product_name,
            quantity: 1,
            unit_cost: 100,
            total_cost: 100,
          })),
        },
      }
    );
    const order = await ProductOrderModel.findOne({ pod_id: podId }).lean().orFail();
    await PodShopReturnModel.create({
      return_no: `RET-COM-${++seq}`,
      order_id: order._id,
      order_no: order.order_no,
      payment_id: order.payment_id,
      buyer_id: order.buyer_id,
      items: [{ product_id: returned._id, qty: 1, unit_cost: 100 }],
      reason: 'Too small',
      gross: 100,
      status: 'REFUNDED',
    });
    // Asked before the return: both units, at the 5% default commission.
    const releaseId = await seedRelease(podId, seller._id, {
      amount_requested: 190,
      sale_gross_amount: 200,
      sale_commission_amount: 10,
    });

    await svc.review(
      releaseId,
      { status: 'APPROVED', approval_type: 'PARTIAL', approved_amount: 95, approval_reason: 'One came back' },
      reviewer
    );

    const release = await PaymentReleaseModel.findById(releaseId).lean().orFail();
    expect(release.sale_commission_amount).toBe(5);
    expect(release.commission_invoice?.total_amount).toBe(5);
  });

  it.each([
    ['the brand is registered in another state', { gstin: '09BBBBB0000B1Z5' }, '09', '09BBBBB0000B1Z5'],
    ['an unregistered brand is placed by its address', { state: 'Karnataka' }, '29', ''],
    ['an unplaceable brand is placed with Duncit', { state: 'Atlantis' }, '27', ''],
  ])('takes the place of supply when %s', async (_case, brand, place, gstin) => {
    await setUp();
    const { releaseId } = await seedStall(brand);

    await approve(releaseId);

    expect(await invoiceOf(releaseId)).toMatchObject({ place_of_supply: place, recipient: { gstin } });
  });

  it('bills the beneficiary by name when the seller has no brand, from Duncit’s trading name if that is all', async () => {
    await setUp({ business_legal_name: '' });
    const { releaseId } = await seedStall(null);

    await approve(releaseId);

    expect(await invoiceOf(releaseId)).toMatchObject({
      supplier: { name: 'Duncit' },
      recipient: { name: 'Sel Ler', address: '', gstin: '' },
    });
  });

  it('falls back to the seller’s own brand for a product that names none', async () => {
    await setUp();
    const seller = await seedSeller();
    await seedBrand(seller._id, { brand_name: 'Own Brand' });
    const releaseId = await seedRelease(await seedPod([await seedProduct(seller._id)]), seller._id);

    await approve(releaseId);

    expect(await invoiceOf(releaseId)).toMatchObject({ recipient: { name: 'Own Brand' } });
  });

  it('issues none when the brands sold hold different GSTINs, and still pays', async () => {
    await setUp();
    const seller = await seedSeller();
    const products: Product[] = [];
    for (const gstin of ['27BBBBB0000B1Z5', '09BBBBB0000B1Z5']) {
      products.push(await seedProduct(seller._id, (await seedBrand(seller._id, { gstin }))._id));
    }
    const releaseId = await seedRelease(await seedPod(products), seller._id);

    const paid = await approve(releaseId);

    expect(paid).toMatchObject({ status: 'APPROVED', commission_invoice_no: null });
    expect(await counter()).toBe(0);
  });

  it('issues nothing, and says nothing, while the commission switch is off', async () => {
    await setUp({ 'gst_setup.types.platform_commission': { enabled: false, rate: 18 } });
    const { releaseId } = await seedStall();
    const warn = jest.spyOn(logs.server, 'warn');

    await approve(releaseId);

    expect(await invoiceOf(releaseId)).toBeNull();
    expect(await counter()).toBe(0);
    expect(warn).not.toHaveBeenCalledWith('commissionInvoice', 'issue', expect.anything());
  });

  it.each([
    ['there is no SAC', { 'gst_setup.commission_sac': '' }, {}, { has_sac: false }],
    ['Duncit is not registered', { gst_registered: false }, {}, { registered: false }],
    ['Duncit has no GSTIN', { business_gstin: '' }, {}, { registered: false }],
    ['the rate is 0', { 'gst_setup.types.platform_commission': { enabled: true, rate: 0 } }, {}, { has_rate: false }],
    ['no commission was kept', {}, { sale_commission_amount: 0 }, { has_commission: false }],
    ['no sale is recorded', {}, { sale_commission_amount: null, sale_gross_amount: null }, { has_commission: false }],
  ])('issues no tax invoice when %s', async (_case, settings, release, flag) => {
    await setUp(settings);
    const { releaseId } = await seedStall({}, release);
    const warn = jest.spyOn(logs.server, 'warn');

    const paid = await approve(releaseId);

    expect(paid).toMatchObject({ status: 'APPROVED', commission_invoice_no: null });
    expect(await counter()).toBe(0);
    expect(warn).toHaveBeenCalledWith('commissionInvoice', 'issue', expect.objectContaining(flag));
  });

  it('is only for a seller payout that was approved', async () => {
    await setUp();
    const host = await seedStall({}, { kind: 'HOST_PAYMENT' });
    const rejected = await seedStall();

    await approve(host.releaseId);
    await svc.review(rejected.releaseId, { status: 'REJECTED', approval_reason: 'No' }, reviewer);

    expect(await invoiceOf(host.releaseId)).toBeNull();
    expect(await invoiceOf(rejected.releaseId)).toBeNull();
    expect(await counter()).toBe(0);
  });
});

describe('downloading the commission invoice', () => {
  const issued = async (brand: Record<string, unknown>, settings: Record<string, unknown> = {}) => {
    await setUp(settings);
    const stall = await seedStall(brand);
    await approve(stall.releaseId);
    return stall;
  };

  it('gives Finance and the billed seller the PDF, and logs who took it', async () => {
    const { seller, releaseId } = await issued(
      { brand_name: 'Acme', gstin: '27BBBBB0000B1Z5' },
      { invoice_support_email: 'billing@duncit.test', invoice_support_phone: '+91 90000 00000' }
    );
    const info = jest.spyOn(logs.server, 'info');
    const invoice = await invoiceOf(releaseId);

    let file: Awaited<ReturnType<typeof download>> | undefined;
    const drawn = (
      await capturePdfText(async () => {
        file = await download(releaseId, as(['ECOMM_MANAGER'], String(seller._id)));
      })
    ).map((entry) => entry.text);

    expect(file?.filename).toBe(`commission-invoice-${invoice?.invoice_no.replaceAll('/', '-')}.pdf`);
    expect(file?.mime).toBe('application/pdf');
    expect(
      Buffer.from(file?.content_base64 ?? '', 'base64')
        .subarray(0, 4)
        .toString()
    ).toBe('%PDF');
    expect(drawn).toEqual(
      expect.arrayContaining(['TAX INVOICE', invoice?.invoice_no, '998599', 'CGST (9%)', 'SGST (9%)'])
    );
    expect(drawn.some((text) => text.includes('GSTIN: 27BBBBB0000B1Z5'))).toBe(true);
    expect(drawn.some((text) => text.includes('billing@duncit.test'))).toBe(true);
    expect(info).toHaveBeenCalledWith('commissionInvoice', 'download', {
      release_id: expect.stringContaining('rel_com'),
      actor_id: String(seller._id),
    });
    await expect(download(releaseId)).resolves.toMatchObject({ mime: 'application/pdf' });
    await expect(download(releaseId, as([FINANCE_READER]))).resolves.toMatchObject({ mime: 'application/pdf' });
  });

  it('shows IGST to a seller in another state, and names the currency the font cannot draw', async () => {
    const { releaseId } = await issued({ state: 'Delhi' }, { currency_symbol: '₹' });

    const drawn = (await capturePdfText(() => download(releaseId))).map((entry) => entry.text);

    expect(drawn).toEqual(expect.arrayContaining(['IGST (18%)', 'All amounts are in Indian Rupees (INR).']));
    expect(drawn.some((text) => text.includes('GSTIN: Unregistered'))).toBe(true);
    expect(drawn).not.toContain('CGST (9%)');
  });

  it('reads as not found to anyone else, and where there is no invoice', async () => {
    const { releaseId } = await issued({});
    const bare = await seedStall();

    await expect(download(releaseId, as(['ECOMM_MANAGER']))).rejects.toMatchObject(NOT_FOUND);
    await expect(download(bare.releaseId)).rejects.toMatchObject(NOT_FOUND);
    await expect(download(String(new Types.ObjectId()))).rejects.toMatchObject(NOT_FOUND);
    await expect(download('nope')).rejects.toMatchObject(NOT_FOUND);
    await expect(download(releaseId, { user: null } as unknown as GraphQLContext)).rejects.toThrow();
  });
});

describe('GST charged on top of the commission', () => {
  const ON_TOP = { 'gst_setup.commission_gst_on_top': true };
  const balanceOf = async (userId: Types.ObjectId) =>
    (await WalletModel.findOne({ user_id: userId }).lean())?.balance ?? 0;
  const partly = (id: string, approved_amount: number) =>
    svc.review(
      id,
      { status: 'APPROVED', approval_type: 'PARTIAL', approved_amount, approval_reason: 'Part now' },
      reviewer
    );
  const terms = () => financeResolvers.Query.commissionGstTerms(undefined, {}, as(['ECOMM_MANAGER']));

  it('adds it to the invoice and takes it from the payout at approval', async () => {
    await setUp(ON_TOP);
    const { seller, releaseId } = await seedStall();
    const info = jest.spyOn(logs.server, 'info');

    const paid = await approve(releaseId);

    expect(await invoiceOf(releaseId)).toMatchObject({
      taxable_amount: 118,
      gst_amount: 21.24,
      total_amount: 139.24,
      gst_on_top_amount: 21.24,
    });
    expect(paid).toMatchObject({ approved_amount: 1062, commission_gst_deducted: 21.24 });
    expect(await balanceOf(seller._id)).toBe(1040.76);
    expect(releasePayout(await PaymentReleaseModel.findById(releaseId).orFail())).toBe(1040.76);
    expect(info).toHaveBeenCalledWith(
      'commissionInvoice',
      'issue',
      expect.objectContaining({ gst_on_top_amount: 21.24 })
    );
    const drawn = (await capturePdfText(() => download(releaseId))).map((entry) => entry.text);
    expect(drawn).toEqual(expect.arrayContaining(['$118.00', '$139.24']));
  });

  it('leaves a payout approved with GST inside as it was after Finance switches', async () => {
    await setUp();
    const { seller, releaseId } = await seedStall();
    await approve(releaseId);

    await setUp(ON_TOP);
    const again = await issueCommissionInvoice(await PaymentReleaseModel.findById(releaseId).orFail(), undefined);

    expect(again.commission_invoice).toMatchObject({ total_amount: 118, gst_on_top_amount: 0 });
    expect(releasePayout(again)).toBe(1062);
    expect(await balanceOf(seller._id)).toBe(1062);
  });

  // A seller with no PAN: 5% TDS on the whole Rs 1180 sale, GST on the commission or not.
  const TDS_ON = { ...ON_TOP, 'tax_deductions.tds_enabled': true };

  it('works the income tax on the same sale as before, and takes the GST besides', async () => {
    await setUp(TDS_ON);
    const { seller, releaseId } = await seedStall();

    await approve(releaseId);

    const release = await PaymentReleaseModel.findById(releaseId).lean().orFail();
    expect(release.tax).toMatchObject({ taxable_amount: 1180, tds_amount: 59 });
    expect(await balanceOf(seller._id)).toBe(981.76);
  });

  it('takes no income tax out of money the GST already took', async () => {
    await setUp(TDS_ON);
    const { seller, releaseId } = await seedStall();

    await partly(releaseId, 21.24);

    const release = await PaymentReleaseModel.findById(releaseId).lean().orFail();
    expect(release.tax).toMatchObject({ tds_due_amount: 1.18, tds_amount: 0 });
    expect(releasePayout(release)).toBe(0);
    expect(await balanceOf(seller._id)).toBe(0);
  });

  it('holds an approval too small to cover the GST, writing nothing', async () => {
    await setUp(ON_TOP);
    const { seller, releaseId } = await seedStall();

    await expect(partly(releaseId, 21.23)).rejects.toThrow('Approve at least 21.24');

    expect((await PaymentReleaseModel.findById(releaseId).lean())?.status).toBe('PENDING');
    expect(await counter()).toBe(0);
    expect(await balanceOf(seller._id)).toBe(0);
  });

  it.each([
    [21.24, 0],
    [50, 28.76],
  ])('pays a part approval of %d less the GST, never below nothing', async (approved, credited) => {
    await setUp(ON_TOP);
    const { seller, releaseId } = await seedStall();

    await partly(releaseId, approved);

    expect(await balanceOf(seller._id)).toBe(credited);
    expect(await invoiceOf(releaseId)).toMatchObject({ total_amount: 139.24 });
  });

  it.each([
    ['the commission rate is switched off', { 'gst_setup.types.platform_commission': { enabled: false, rate: 18 } }],
    ['Duncit is not registered', { gst_registered: false }],
    ['there is no SAC', { 'gst_setup.commission_sac': '' }],
  ])('takes nothing extra when %s', async (_case, settings) => {
    await setUp({ ...ON_TOP, ...settings });
    const { seller, releaseId } = await seedStall();

    const paid = await approve(releaseId);

    expect(paid).toMatchObject({ commission_invoice_no: null, commission_gst_deducted: 0 });
    expect(await balanceOf(seller._id)).toBe(1062);
    await expect(terms()).resolves.toEqual({ charged: false, on_top: false, rate_pct: 18 });
  });

  it('tells any signed-in seller how the GST is billed', async () => {
    await setUp();
    await expect(terms()).resolves.toEqual({ charged: true, on_top: false, rate_pct: 18 });

    await setUp(ON_TOP);
    await expect(terms()).resolves.toEqual({ charged: true, on_top: true, rate_pct: 18 });

    await expect(
      financeResolvers.Query.commissionGstTerms(undefined, {}, { user: null } as unknown as GraphQLContext)
    ).rejects.toThrow();
  });
});

describe('the invoice prefix', () => {
  const save = (invoice_prefix: string) =>
    financeResolvers.Mutation.updateFinanceSettings(undefined, { input: { invoice_prefix } }, as(['SUPER_ADMIN']));

  it('takes a new prefix only when its numbers stay within 16 characters of rule 46(b)', async () => {
    const refused = { extensions: { code: 'BAD_USER_INPUT', field: 'invoice_prefix' } };

    await expect(save('DN-1')).resolves.toMatchObject({ invoice_prefix: 'DN-1' });
    await expect(save('DUNCT')).rejects.toMatchObject(refused);
    await expect(save('D_1')).rejects.toMatchObject(refused);
    expect((await FinanceSettingsModel.findOne().lean())?.invoice_prefix).toBe('DN-1');
  });

  it('keeps a long prefix saved earlier usable', async () => {
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { invoice_prefix: 'DUNCIT' } },
      { upsert: true }
    );

    await expect(save('DUNCIT')).resolves.toMatchObject({ invoice_prefix: 'DUNCIT' });
    await expect(save('DUNCIT2')).rejects.toThrow('at most 4');
  });
});
