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
import { UserModel } from '@modules/access/user/user.model';
import { priceStoreCart, type StoreLine } from '@modules/commerce/store/store.pricing';
import { StoreSettingsModel } from '@modules/commerce/store/storeSettings.model';
import { CoinBalanceModel } from '@modules/finance/coin/coin.model';
import { paymentService, SHOP_COINS_MESSAGE } from '@modules/finance/payment/payment.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { FinanceSettingsModel } from '../../finance.model';
import { financeResolvers } from '../../finance.resolver';
import type { GstSetupInput } from '../../gstSetup';
import { BRAND_CLOSED_MESSAGE, SHOP_CLOSED_MESSAGE } from '../../podShopOrdering';

/**
 * The pod shop's view-only hold: off until Finance turns it on, then closed
 * until Duncit holds a GSTIN and a TAN — refused by the server, not only hidden.
 */
const finance = { user: { id: new Types.ObjectId().toHexString(), roles: ['FINANCE_MANAGER'] } } as unknown as GraphQLContext;
const GSTIN = '27AAAAA0000A1Z5';
let seq = 0;

const setup = (input: GstSetupInput) => financeResolvers.Mutation.updateGstSetup(undefined, { input }, finance);
const ordering = () => financeResolvers.Query.podShopOrdering();

const register = () =>
  FinanceSettingsModel.updateOne(
    { singleton_key: 'finance' },
    { $set: { gst_registered: true, business_gstin: GSTIN, gst_pct: 18 } },
    { upsert: true }
  );

const contact = {
  contact_email: 'asha@x.com',
  contact_phone_extension: '+91',
  contact_phone_number: '9876543210',
  billing: { line1: '1 Road', city: 'Pune', state: 'MH', pincode: '411001' },
  checkout_url: 'https://app/checkout',
};

const seedUser = () =>
  UserModel.create({ auth: { email: `shop${++seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' }, metadata: { status: 'ACTIVE' } });

const seedBrand = (gstin: string) =>
  EcommBrandModel.collection.insertOne({ brand_name: `Brand ${++seq}`, gstin, live: true, user_id: new Types.ObjectId() });

/** A pod whose shop sells one shipped toy, and the cart that buys it. */
async function seedCart(brandId?: Types.ObjectId) {
  const warehouse = await BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: `WH-${++seq}`, pincode: '110001' });
  const product = await InventoryProductModel.create({
    product_name: 'Toy',
    sku: `SHOP-${seq}`,
    unit_cost: 500,
    inventory_count: 10,
    delivery_target: 'SHIPROCKET',
    pickup_location_id: warehouse._id,
    weight_kg: 1,
    delivery_charge: 40,
    ownership: 'DUNCIT',
    brand_id: brandId ?? null,
  });
  const pod = await PodModel.create({
    pod_id: `shop-pod-${seq}`,
    pod_title: 'Supper',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_date_time: new Date(Date.now() + 86400_000),
    pod_type: 'PAID',
    pod_amount: 1000,
    products_enabled: true,
    product_requests: [{ product_id: product._id, product_name: 'Toy', unit_cost: 500, quantity: 5, total_cost: 2500 }],
  });
  return {
    pod,
    product,
    input: {
      ...contact,
      items: [{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }],
      shipping_address: { ...contact.billing, name: 'Asha', phone: '+91 9876543210', email: 'asha@x.com', country: 'India' },
    },
  };
}

beforeEach(() => enableProducts());

describe('pod shop view-only hold', () => {
  it('is off by default: the shop sells with no GSTIN or TAN on file', async () => {
    const user = await seedUser();
    const { input } = await seedCart((await seedBrand('')).insertedId);
    expect(await ordering()).toEqual({ open: true, closed_product_ids: [] });
    expect(await financeResolvers.Query.gstSetup(undefined, undefined, finance)).toMatchObject({ shop_needs_tax_ids: false, shop_open: true });
    await expect(paymentService.dummyProductCheckout(input, String(user._id))).resolves.toMatchObject({ status: 'SUCCESS' });
  });

  it('refuses a shop order and a booking add-on while held with GST or TAN missing', async () => {
    const user = await seedUser();
    const { pod, product, input } = await seedCart();
    const held = await setup({ shop_needs_tax_ids: true });
    expect(held).toMatchObject({ shop_needs_tax_ids: true, shop_open: false });
    await expect(paymentService.dummyProductCheckout(input, String(user._id))).rejects.toThrow(SHOP_CLOSED_MESSAGE);
    // GST alone is not enough: the TAN is still missing.
    await register();
    expect(await ordering()).toEqual({ open: false, closed_product_ids: [] });
    await expect(
      paymentService.dummyCheckout(
        { ...contact, pod_id: String(pod._id), selected_products: [{ product_id: String(product._id), quantity: 1 }], shipping_address: input.shipping_address },
        String(user._id)
      )
    ).rejects.toThrow(SHOP_CLOSED_MESSAGE);
    // The seat itself still books.
    await expect(paymentService.dummyCheckout({ ...contact, pod_id: String(pod._id) }, String(user._id))).resolves.toMatchObject({
      status: 'SUCCESS',
    });
  });

  it('stays closed when the stored TAN is null rather than blank', async () => {
    await register();
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { pod_shop_needs_tax_ids: true, business_tan: null } });
    expect(await ordering()).toEqual({ open: false, closed_product_ids: [] });
  });

  it('opens once GSTIN and TAN are on file, and stays closed for a brand with no GSTIN', async () => {
    const user = await seedUser();
    const good = (await seedBrand(GSTIN)).insertedId;
    const bare = (await seedBrand('')).insertedId;
    await register();
    await setup({ tan: 'DELA12345B', shop_needs_tax_ids: true });
    const held = await seedCart(bare);
    await seedCart(good);
    expect(await ordering()).toEqual({ open: true, closed_product_ids: [String(held.product._id)] });

    await expect(paymentService.dummyProductCheckout((await seedCart(good)).input, String(user._id))).resolves.toMatchObject({
      status: 'SUCCESS',
    });
    await expect(paymentService.dummyProductCheckout((await seedCart()).input, String(user._id))).resolves.toMatchObject({
      status: 'SUCCESS',
    });
    await expect(paymentService.dummyProductCheckout(held.input, String(user._id))).rejects.toThrow(BRAND_CLOSED_MESSAGE);
    // A product naming a brand that is gone is not sold either.
    await expect(
      paymentService.dummyProductCheckout((await seedCart(new Types.ObjectId())).input, String(user._id))
    ).rejects.toThrow();

    // Removing the TAN closes a held shop; lifting the hold opens it again.
    expect(await setup({ tan: '' })).toMatchObject({ shop_open: false });
    expect(await setup({ shop_needs_tax_ids: false })).toMatchObject({ shop_open: true, shop_needs_tax_ids: false });
  });
});

describe('Duncit Coins on shop orders', () => {
  it('refuses a pod shop order that asks to spend coins, and takes one that asks for none', async () => {
    const user = await seedUser();
    await CoinBalanceModel.create({ user_id: user._id, balance: 300 });
    const { input } = await seedCart();
    await expect(paymentService.dummyProductCheckout({ ...input, redeem_coins: 100 }, String(user._id))).rejects.toThrow(
      SHOP_COINS_MESSAGE
    );
    const paid = await paymentService.dummyProductCheckout({ ...input, redeem_coins: 0 }, String(user._id));
    expect(paid).toMatchObject({ status: 'SUCCESS', coins_redeemed: 0, total: 540 });
    // Nothing is spent; the order still earns at Finance's shop rate.
    expect(await CoinBalanceModel.findOne({ user_id: user._id }).lean()).toMatchObject({
      balance: 300 + paid.coins_earned,
    });
  });

  it('spends none on a pet-store cart, whatever the client asks', async () => {
    const user = await seedUser();
    await CoinBalanceModel.create({ user_id: user._id, balance: 300 });
    const line = { product_id: new Types.ObjectId().toHexString(), variant_id: '', quantity: 1, gross: 1050, unit_cost: 1050, mrp: 1050, hsn_code: '9503', warehouse_id: '', cod_available: true, issue: null, weight_kg: 1, length_cm: 1, breadth_cm: 1, height_cm: 1 } as unknown as StoreLine;
    const asked = { lines: [line], settings: new StoreSettingsModel({ free_shipping_above: 1 }), pincode: '122002', paymentMethod: 'PREPAID' as const, userId: String(user._id), redeemCoins: 200 };
    const quote = await priceStoreCart(asked);
    expect(quote.coins_redeemed).toBe(0);
    expect(quote.quote.total).toBe(1050);
  });
});
