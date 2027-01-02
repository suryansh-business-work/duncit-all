jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/invoice/invoice.pdf', () => ({ generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')) }));
jest.mock('@modules/finance/payment/payment.invoice', () => ({ invoiceDataForPayment: jest.fn().mockResolvedValue({}) }));
jest.mock('@modules/commerce/shiprocket/shiprocket.gateway', () => ({
  getServiceability: jest.fn(),
  isShiprocketConfigured: jest.fn().mockResolvedValue(false),
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { enableProducts } from '@test/feature-flags';
import { ClubModel } from '@modules/clubs/club/club.model';
import { priceStoreCart, type StoreLine } from '@modules/commerce/store/store.pricing';
import { StoreSettingsModel } from '@modules/commerce/store/storeSettings.model';
import { CoinBalanceModel } from '@modules/finance/coin/coin.model';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { paymentService } from '@modules/finance/payment/payment.service';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { moneyRates } from '@modules/venues/venuePricing/venuePricing.service';
import { FinanceSettingsModel } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import type { GstSetupInput } from '../../gstSetup';

/**
 * What the GST & tax rates do to real checkouts. Prices include GST, so a rate
 * moves the tax split and never the amount the buyer pays.
 */
const finance = { user: { id: new Types.ObjectId().toHexString(), roles: ['FINANCE_MANAGER'] } } as unknown as GraphQLContext;
const GSTIN = '27AAAAA0000A1Z5';
let seq = 0;

const setup = (input: GstSetupInput) => financeResolvers.Mutation.updateGstSetup(undefined, { input }, finance);
const on = (type: string, rate: number) => ({ type, enabled: true, rate });

const register = () =>
  FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    { $set: { gst_registered: true, business_gstin: GSTIN, gst_pct: 18 } },
    { upsert: true }
  );

const seedUser = () =>
  UserModel.create({ auth: { email: `gst${++seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' }, metadata: { status: 'ACTIVE' } });

const contact = {
  contact_email: 'asha@x.com',
  contact_phone_extension: '+91',
  contact_phone_number: '9876543210',
  billing: { line1: '1 Road', city: 'Pune', state: 'MH', pincode: '411001' },
  checkout_url: 'https://app/checkout',
};

const seedPod = async (over: Record<string, unknown> = {}) => {
  const food = await CategoryModel.collection.insertOne({ name: `Food ${++seq}`, slug: `food-${seq}` });
  const club = await ClubModel.collection.insertOne({ category_id: food.insertedId, super_category_id: null });
  const pod = await PodModel.create({
    pod_id: `gst-pod-${seq}`,
    pod_title: 'Supper',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: club.insertedId,
    pod_description: 'd',
    pod_date_time: new Date(Date.now() + 86400_000),
    pod_type: 'PAID',
    pod_amount: 1050,
    ...over,
  });
  return { pod, categoryId: String(food.insertedId) };
};

describe('GST & tax at checkout', () => {
  it("bills a pod at its event category's rate, in the preview and in the charge, coins included", async () => {
    await register();
    const user = await seedUser();
    const { pod, categoryId } = await seedPod();
    await setup({ types: [on('POD_BOOKING', 18)], event_rates: [{ category_id: categoryId, label: 'Food', rate: 5 }] });
    await CoinBalanceModel.create({ user_id: user._id, balance: 210 });

    const preview = await paymentService.quoteCheckout({ amount: 1050, pod_id: String(pod._id) }, String(user._id));
    // 1050 includes 5%: GST 50.
    expect(preview).toMatchObject({ gst_pct: 5, gst_amount: 50, total: 1050 });
    const many = await paymentService.quoteCheckout({ amount: 1050, pod_id: String(pod._id), seats: 2 }, String(user._id));
    expect(many).toMatchObject({ gst_pct: 5, gst_amount: 100, total: 2100 });

    const paid = await paymentService.dummyCheckout(
      { ...contact, amount: 1050, pod_id: String(pod._id), redeem_coins: 210 },
      String(user._id)
    );
    // Coins cut the bill to 840, re-priced at the same 5%.
    expect(paid).toMatchObject({ gst_pct: 5, gst_amount: 40, total: 840 });
  });

  it('bills a pod as before while the booking type is off', async () => {
    await register();
    const user = await seedUser();
    const { pod } = await seedPod({ pod_amount: 1180 });
    const preview = await paymentService.quoteCheckout({ amount: 1180, pod_id: String(pod._id) }, String(user._id));
    expect(preview).toMatchObject({ gst_pct: 18, gst_amount: 180, total: 1180 });
  });

  it("bills a pod-shop cart at each product's HSN rate and the delivery at the delivery rate", async () => {
    await enableProducts();
    await register();
    const user = await seedUser();
    const warehouse = await BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: 'GST-WH', pincode: '110001' });
    const product = await InventoryProductModel.create({
      product_name: 'Toy',
      sku: `GST-${++seq}`,
      unit_cost: 525,
      inventory_count: 10,
      delivery_target: 'SHIPROCKET',
      pickup_location_id: warehouse._id,
      weight_kg: 1,
      delivery_charge: 118,
      ownership: 'DUNCIT',
      hsn_code: '95030090',
    });
    const { pod } = await seedPod({
      products_enabled: true,
      product_requests: [{ product_id: product._id, product_name: 'Toy', unit_cost: 525, quantity: 5, total_cost: 2625 }],
    });
    const input = {
      ...contact,
      items: [{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }],
      shipping_address: { ...contact.billing, name: 'Asha', phone: '+91 9876543210', email: 'asha@x.com', country: 'India' },
    };
    await setup({ types: [on('SHOP_PRODUCT', 18), on('DELIVERY_FEE', 18)] });

    const paid = await paymentService.dummyProductCheckout(input, String(user._id));
    // 1050 of toys at 5% (GST 50) and 118 delivery at 18% (GST 18).
    expect(paid.total).toBe(1168);
    expect(paid.gst_amount).toBeCloseTo(68, 1);
  });

  it('takes the coupon off the goods before splitting the GST, and leaves delivery whole', async () => {
    await enableProducts();
    await register();
    const user = await seedUser();
    const warehouse = await BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: 'GST-CPN', pincode: '110001' });
    // No HSN on the product: the cart's default goods rate applies to it.
    const product = await InventoryProductModel.create({
      product_name: 'Rope',
      sku: `GST-${++seq}`,
      unit_cost: 590,
      inventory_count: 20,
      delivery_target: 'SHIPROCKET',
      pickup_location_id: warehouse._id,
      weight_kg: 1,
      delivery_charge: 118,
      ownership: 'DUNCIT',
    });
    const { pod } = await seedPod({
      products_enabled: true,
      product_requests: [{ product_id: product._id, product_name: 'Rope', unit_cost: 590, quantity: 10, total_cost: 5900 }],
    });
    await CouponModel.create([
      { code: 'TEN', discount_pct: 10, scope: 'GLOBAL' },
      { code: 'ALL', discount_pct: 100, scope: 'GLOBAL' },
    ]);
    await setup({ types: [on('SHOP_PRODUCT', 5), on('DELIVERY_FEE', 18)] });
    const buy = (coupon_code: string) =>
      paymentService.dummyProductCheckout(
        {
          ...contact,
          coupon_code,
          items: [{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }],
          shipping_address: { ...contact.billing, name: 'Asha', phone: '+91 9876543210', email: 'asha@x.com', country: 'India' },
        },
        String(user._id)
      );

    // Goods 1180 less 10% is 1062 at 5% (GST 50.57); delivery 118 at 18% (GST 18).
    const part = await buy('TEN');
    expect(part.total).toBe(1180);
    expect(part.gst_amount).toBeCloseTo(68.57, 1);
    // Goods free: only the delivery is billed, at the delivery rate.
    const free = await buy('ALL');
    expect(free).toMatchObject({ total: 118, gst_pct: 18, gst_amount: 18 });
  });

  it('prices a pet-store cart by HSN and leaves it alone while both types are off', async () => {
    await register();
    const line = { product_id: new Types.ObjectId().toHexString(), variant_id: '', quantity: 1, gross: 1050, unit_cost: 1050, mrp: 1050, hsn_code: '9503', warehouse_id: '', cod_available: true, issue: null, weight_kg: 1, length_cm: 1, breadth_cm: 1, height_cm: 1 } as unknown as StoreLine;
    const cart = () =>
      priceStoreCart({
        lines: [line],
        settings: new StoreSettingsModel({ free_shipping_above: 1, flat_shipping_fee: 49 }),
        pincode: '122002',
        paymentMethod: 'PREPAID',
      });
    expect((await cart()).quote.gst_pct).toBe(18);
    await setup({ types: [on('SHOP_PRODUCT', 18)] });
    expect((await cart()).quote).toMatchObject({ gst_pct: 5, gst_amount: 50, total: 1050 });
  });

  it('charges exactly as before when rates are edited but every switch is left off', async () => {
    await enableProducts();
    await register();
    const user = await seedUser();
    const { pod, categoryId } = await seedPod({ pod_amount: 1180 });
    const venue = await VenueModel.collection.insertOne({ venue_name: 'Hall', gstin: GSTIN });
    const line = { product_id: new Types.ObjectId().toHexString(), variant_id: '', quantity: 1, gross: 1180, unit_cost: 1180, mrp: 1180, hsn_code: '9503', warehouse_id: '', cod_available: true, issue: null, weight_kg: 1, length_cm: 1, breadth_cm: 1, height_cm: 1 } as unknown as StoreLine;
    const bills = async () => ({
      pod: await paymentService.quoteCheckout({ amount: 1180, pod_id: String(pod._id), seats: 3 }, String(user._id)),
      store: (
        await priceStoreCart({
          lines: [line],
          settings: new StoreSettingsModel({ flat_shipping_fee: 49, cod_fee: 20 }),
          pincode: '122002',
          paymentMethod: 'COD',
        })
      ).quote,
      venue: (await moneyRates(String(venue.insertedId))).gstPct,
    });
    const before = await bills();

    const off = (type: string) => ({ type, enabled: false, rate: 3 });
    await setup({
      types: ['POD_BOOKING', 'VENUE_RENT', 'RESTAURANT_ORDER', 'SHOP_PRODUCT', 'PLATFORM_COMMISSION', 'DELIVERY_FEE'].map(off),
      event_rates: [{ category_id: categoryId, label: 'Food', rate: 40 }],
      shop_rates: [{ label: 'Toys', code: '9503', rate: 40 }],
      valid_slabs: [0, 3],
    });

    expect(await bills()).toEqual(before);
    expect(before.pod).toMatchObject({ gst_pct: 18, total: 3540 });
    expect(before.venue).toBe(18);
  });

  it("uses the venue-rent rate on a venue's own price, only for a venue with a GSTIN", async () => {
    await register();
    const venue = await VenueModel.collection.insertOne({ venue_name: 'Hall', gstin: GSTIN });
    const bare = await VenueModel.collection.insertOne({ venue_name: 'Loft', gstin: '' });
    expect((await moneyRates(String(venue.insertedId))).gstPct).toBe(18);
    await setup({ types: [on('VENUE_RENT', 5)] });
    expect((await moneyRates(String(venue.insertedId))).gstPct).toBe(5);
    expect((await moneyRates(String(bare.insertedId))).gstPct).toBe(0);
  });
});
