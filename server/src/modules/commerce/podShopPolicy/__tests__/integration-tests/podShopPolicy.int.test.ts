jest.mock('@modules/commerce/shiprocket/shiprocket.gateway', () => ({
  isShiprocketConfigured: jest.fn().mockResolvedValue(false),
  getServiceability: jest.fn(),
}));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { LegalInfoModel } from '@modules/content/legalInfo/legalInfo.model';
import { GrievanceOfficerModel } from '@modules/content/grievance/grievanceOfficer.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { productOrderService } from '@modules/commerce/productOrder/productOrder.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { shiprocketService } from '@modules/commerce/shiprocket/shiprocket.service';
import { podShopPolicyService } from '../../podShopPolicy.service';
import { podShopTermsService } from '../../podShopTerms.service';
import { podShopPolicyResolvers } from '../../podShopPolicy.resolver';
import { unsetPolicy } from '../../podShopPolicy.rules';

/** A brand's Pod Shop rules against a real database: saving, what a buyer is told, and what is charged. */

let seq = 0;
const actor = new Types.ObjectId().toHexString();

const seedBrand = (over: Record<string, unknown> = {}) =>
  EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: `Brand ${++seq}`, ...over });

const seedProduct = (over: Record<string, unknown> = {}) =>
  InventoryProductModel.create({ product_name: 'Kit', sku: `PSP-${++seq}`, unit_cost: 100, ...over });

const COMPLETE_BRAND = {
  registered_business_name: 'Acme Goods LLP',
  gstin: '27ABCDE1234F1Z5',
  address_line1: '1 Mill Road',
  city: 'Pune',
  website_url: 'https://acme.example',
};

describe('podShopPolicyService', () => {
  it('reads an untouched brand as unset, then saves and reads back its rules', async () => {
    const brand = await seedBrand();
    const id = String(brand._id);
    await expect(podShopPolicyService.get(id)).resolves.toEqual(unsetPolicy());

    const saved = await podShopPolicyService.save(id, { returns_allowed: false, delivery_fee: 49 }, actor);
    expect(saved).toEqual({ ...unsetPolicy(), returns_allowed: false, delivery_fee: 49 });
    await expect(podShopPolicyService.get(id)).resolves.toEqual(saved);

    // Saving again without a field clears it.
    await podShopPolicyService.save(id, {}, actor);
    await expect(podShopPolicyService.get(id)).resolves.toEqual(unsetPolicy());
  });

  it('refuses an unknown brand', async () => {
    await expect(podShopPolicyService.get('nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(podShopPolicyService.save(String(new Types.ObjectId()), {}, actor)).rejects.toThrow('Brand not found');
  });

  it('lists everything a bare brand still has to record, counting products with no origin', async () => {
    const brand = await seedBrand();
    await seedProduct({ brand_id: brand._id });
    await seedProduct({ brand_id: brand._id, country_of_origin: 'India' });
    await expect(podShopPolicyService.gaps(String(brand._id))).resolves.toEqual([
      { code: 'SELLER_NAME', count: 1 },
      { code: 'SELLER_ADDRESS', count: 1 },
      { code: 'SELLER_GSTIN', count: 1 },
      { code: 'CUSTOMER_CARE', count: 1 },
      { code: 'COUNTRY_OF_ORIGIN', count: 1 },
      { code: 'GRIEVANCE_OFFICER', count: 1 },
    ]);
  });

  it('reports nothing once the brand, its products and the officer are on record', async () => {
    const brand = await seedBrand(COMPLETE_BRAND);
    await podShopPolicyService.save(String(brand._id), { customer_care_email: 'care@acme.example' }, actor);
    await GrievanceOfficerModel.create({ key: 'default', name: 'Officer', email: 'g@x.com', phone: '9876543210' });
    await expect(podShopPolicyService.gaps(String(brand._id))).resolves.toEqual([]);
  });

  it('checks Duncit’s own records when no brand is named, without asking for a GSTIN', async () => {
    await LegalInfoModel.create({
      key: 'default',
      legal_name: 'Duncit Test Private Limited',
      registered_address: '2 Lake View, Pune',
      support_email: 'help@duncit.test',
    });
    await expect(podShopPolicyService.gaps()).resolves.toEqual([{ code: 'GRIEVANCE_OFFICER', count: 1 }]);
  });
});

describe('what a buyer is told', () => {
  it('names the brand as seller from its own record, never its contact person', async () => {
    const brand = await seedBrand({ ...COMPLETE_BRAND, contact_phone: '9000000000', contact_email: 'private@acme.example' });
    await expect(podShopTermsService.seller(String(brand._id))).resolves.toEqual({
      business_name: 'Acme Goods LLP',
      address: '1 Mill Road, Pune, India',
      gstin: '27ABCDE1234F1Z5',
      phone: '',
      email: '',
      website: 'https://acme.example',
    });
  });

  it('shows no seller block when nothing is on record, and no officer until one is named', async () => {
    const brand = await seedBrand();
    await expect(podShopTermsService.seller(String(brand._id))).resolves.toBeNull();
    await expect(podShopTermsService.seller('')).resolves.toBeNull();
    await expect(podShopTermsService.seller('bad-id')).resolves.toBeNull();
    await expect(podShopTermsService.seller(String(new Types.ObjectId()))).resolves.toBeNull();
    await expect(podShopTermsService.grievanceOfficer()).resolves.toBeNull();
  });

  it('leaves a product as it is until the brand sets a returns rule', async () => {
    const brand = await seedBrand();
    const product = { brand_id: String(brand._id), return_window_days: 5 };
    await expect(podShopTermsService.asSold(product)).resolves.toBe(product);
    await expect(podShopTermsService.asSold(null)).resolves.toBeNull();
    await podShopPolicyService.save(String(brand._id), { returns_allowed: false }, actor);
    await expect(podShopTermsService.asSold(product)).resolves.toMatchObject({ return_window_days: 0 });
  });
});

describe('podShopPolicyResolvers', () => {
  const { Query, Mutation, PodProductRequest, PodShopTerms, InventoryProduct } = podShopPolicyResolvers;

  it('lets the products team and Finance read and write, and nobody else', async () => {
    const brand = await seedBrand();
    const args = { brand_doc_id: String(brand._id), input: { delivery_fee: 10 } };
    for (const role of ['PRODUCTS_MANAGER', 'FINANCE_MANAGER']) {
      const ctx = makeContext({ roles: [role] });
      await expect(Mutation.saveBrandPodShopPolicy({}, args, ctx)).resolves.toMatchObject({ delivery_fee: 10 });
      await expect(Query.brandPodShopPolicy({}, args, ctx)).resolves.toMatchObject({ delivery_fee: 10 });
      await expect(Query.podShopDisclosureGaps({}, args, ctx)).resolves.toContainEqual({ code: 'SELLER_NAME', count: 1 });
    }
    for (const ctx of [makeContext({ roles: ['ECOMM_MANAGER'] }), makeContext(null)]) {
      expect(() => Query.brandPodShopPolicy({}, args, ctx)).toThrow();
      expect(() => Query.podShopDisclosureGaps({}, args, ctx)).toThrow();
      expect(() => Mutation.saveBrandPodShopPolicy({}, args, ctx)).toThrow();
    }
  });

  it('resolves the terms of a pod product row, and null for one no longer in the catalogue', async () => {
    const product = await seedProduct({ return_window_days: 7, country_of_origin: 'India' });
    const ctx = makeContext(null);
    const row = { product_id: String(product._id) };
    await expect(PodProductRequest.pod_shop_terms(row, {}, ctx)).resolves.toMatchObject({
      returnable: true,
      country_of_origin: 'India',
    });
    await expect(PodProductRequest.pod_shop_terms(row, {}, ctx)).resolves.toMatchObject({ return_window_days: 7 });
    await expect(PodProductRequest.pod_shop_terms({ product_id: 'x' }, {}, ctx)).resolves.toBeNull();
    await expect(PodProductRequest.pod_shop_terms({}, {}, ctx)).resolves.toBeNull();
    await expect(PodProductRequest.pod_shop_terms({ product_id: String(new Types.ObjectId()) }, {}, ctx)).resolves.toBeNull();
    await expect(InventoryProduct.pod_shop_terms({ return_window_days: 0 })).resolves.toMatchObject({ returnable: false });
    await expect(PodShopTerms.seller({ brand_id: '' })).resolves.toBeNull();
    await expect(PodShopTerms.grievance_officer()).resolves.toBeNull();
  });
});

describe('delivery at checkout', () => {
  const warehouse = () => BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: `PSP-WH-${++seq}`, pincode: '110001' });
  const shipped = (warehouseId: unknown, brandId: unknown, over: Record<string, unknown> = {}) =>
    seedProduct({
      delivery_target: 'SHIPROCKET',
      pickup_location_id: warehouseId,
      weight_kg: 1,
      delivery_charge: 30,
      brand_id: brandId,
      ...over,
    });
  const quote = (...products: { _id: unknown }[]) =>
    shiprocketService.quoteShipping(
      products.map((p) => ({ product_id: String(p._id), quantity: 1 })),
      '560001'
    );

  it('charges a brand with nothing set exactly as before', async () => {
    const brand = await seedBrand();
    const product = await shipped((await warehouse())._id, brand._id);
    await expect(quote(product)).resolves.toMatchObject({ total: 30 });
  });

  it('charges the brand’s flat fee, and nothing from its free-delivery minimum', async () => {
    const brand = await seedBrand();
    const product = await shipped((await warehouse())._id, brand._id, { free_delivery_above: 1 });
    await podShopPolicyService.save(String(brand._id), { delivery_fee: 55, free_delivery_min: 500 }, actor);
    // The brand's minimum replaces the product's own lower one.
    await expect(quote(product)).resolves.toMatchObject({ total: 55 });

    await podShopPolicyService.save(String(brand._id), { delivery_fee: 55, free_delivery_min: 100 }, actor);
    const free = await quote(product);
    expect(free.total).toBe(0);
    expect(free.breakup[0].free).toBe(true);
  });

  it('leaves a parcel holding two brands’ goods on the old rules', async () => {
    const [one, two] = [await seedBrand(), await seedBrand()];
    await podShopPolicyService.save(String(one._id), { delivery_fee: 0 }, actor);
    const wh = await warehouse();
    const parcel = [await shipped(wh._id, one._id), await shipped(wh._id, two._id)];
    await expect(quote(...parcel)).resolves.toMatchObject({ total: 30 });
    await expect(quote(parcel[0])).resolves.toMatchObject({ total: 0 });
  });
});

describe('the window an order is bought under', () => {
  it('snapshots the brand rule on the order line', async () => {
    const brand = await seedBrand();
    await podShopPolicyService.save(String(brand._id), { returns_allowed: true, return_window_days: 12 }, actor);
    const product = await seedProduct({ brand_id: brand._id, return_window_days: 3 });
    const payment = await PaymentModel.create({
      payment_id: `pay-psp-${++seq}`,
      user_id: new Types.ObjectId(),
      user_name: 'Buyer',
      user_email: 'buyer@x.com',
      user_phone: '+91 9000000000',
      subtotal: 100,
      total: 100,
      currency_symbol: '₹',
      metadata: {
        fulfilment_method: 'PICKUP',
        product_lines: [{ product_id: String(product._id), name: 'Kit', quantity: 1, unit_cost: 100, gross: 100 }],
      },
    });
    await productOrderService.createFromPayment(payment);
    const order = await ProductOrderModel.findOne({ payment_id: payment._id }).lean();
    expect(order?.line_items[0].return_window_days).toBe(12);
  });
});
