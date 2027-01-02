jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/invoice/invoice.pdf', () => ({
  generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
}));
jest.mock('../../razorpay.gateway', () => ({
  getRazorpayKeys: jest.fn().mockResolvedValue({ keyId: 'rzp_test', keySecret: 's' }),
  isRazorpayConfigured: jest.fn().mockResolvedValue(false),
  createRazorpayOrder: jest.fn().mockResolvedValue({ id: 'order_test_1' }),
  verifyRazorpaySignature: jest.fn(),
}));

import { Types } from 'mongoose';
import { paymentService } from '../../payment.service';
import { paymentResolvers } from '../../payment.resolver';
import { makeContext } from '@test/harness';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { disableProducts, enableProducts } from '@test/feature-flags';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { receiptForPayment } from '@test/deferred-payment';

let seq = 0;
const seedUser = () =>
  UserModel.create({ auth: { email: `pc${++seq}@x.com` }, profile: { first_name: 'Cart', last_name: 'Buyer' } });

const seedWarehouse = (nickname: string, pincode: string) =>
  BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname, pincode });

const seedShipProduct = (warehouseId: any, over: Record<string, unknown> = {}) =>
  InventoryProductModel.create({
    product_name: 'Shipped Item',
    sku: `SKU-${++seq}`,
    unit_cost: 300,
    inventory_count: 100,
    delivery_target: 'SHIPROCKET',
    pickup_location_id: warehouseId,
    weight_kg: 1,
    delivery_charge: 40,
    ownership: 'DUNCIT',
    ...over,
  });

const seedPodFor = (productId: any, unitCost = 300) =>
  PodModel.create({
    pod_id: `pcpod-${++seq}`,
    pod_title: 'Cart Pod',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_date_time: new Date(Date.now() + 86400_000),
    pod_type: 'PAID',
    pod_amount: 500,
    products_enabled: true,
    product_requests: [
      { product_id: productId, product_name: 'Shipped Item', unit_cost: unitCost, quantity: 10, total_cost: unitCost * 10 },
    ],
  });

const shipAddress = {
  name: 'Cart Buyer', phone: '+91 9876543210', email: 'buyer@x.com',
  line1: '1 A Rd', line2: '', landmark: '', city: 'Pune', state: 'MH', pincode: '560001', country: 'India',
};

const cartInput = (items: any[], over: Record<string, any> = {}) => ({
  items,
  contact_email: 'buyer@x.com',
  contact_phone_extension: '+91',
  contact_phone_number: '9876543210',
  billing: { line1: '1 A Rd', city: 'Pune', state: 'MH', pincode: '411001' },
  checkout_url: 'https://app/cart/checkout',
  shipping_address: shipAddress,
  ...over,
});

const ordersFor = (paymentId: string) => ProductOrderModel.find({ payment_id: new Types.ObjectId(paymentId) });

describe('standalone product checkout', () => {
  // The shop is a flagged feature; this suite is the server with it on.
  beforeEach(enableProducts);

  it('refuses the whole cart while the product system flag is off', async () => {
    await disableProducts();
    const user = await seedUser();
    const warehouse = await seedWarehouse('WH-off', '110001');
    const product = await seedShipProduct(warehouse._id);
    const pod = await seedPodFor(product._id);

    await expect(
      paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }]),
        String(user._id),
      ),
    ).rejects.toThrow(/unavailable/i);
    expect(await ProductOrderModel.countDocuments()).toBe(0);
  });

  it('charges products + fallback delivery, marks the payment PRODUCT, does NOT book the pod, and splits per warehouse', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-A', '110001');
    const product = await seedShipProduct(wh._id, { delivery_charge: 40 });
    const pod = await seedPodFor(product._id, 300);

    const res = await paymentService.dummyProductCheckout(
      cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }]),
      String(user._id)
    );

    // Products 600 + fallback delivery 40 (ShipRocket unconfigured in tests) = 640 gross.
    expect(res.target_type).toBe('PRODUCT');
    expect(res.total).toBe(640);
    expect(res.pod_id).toBeNull();

    // A product purchase never books the pod.
    const freshPod = await PodModel.findById(pod._id);
    expect(freshPod?.pod_attendees ?? []).toHaveLength(0);

    const orders = await ordersFor(res.id);
    expect(orders).toHaveLength(1);
    expect(orders[0].fulfilment_method).toBe('SHIP');
    expect(orders[0].shipping_charge).toBe(40);
    expect(orders[0].total).toBe(orders[0].items_total + 40);
    expect(orders[0].pickup_location_id).toBe('WH-A');
    expect(String(orders[0].pod_id)).toBe(String(pod._id));
  });

  it('makes one payment but a product order per pod for a multi-pod cart', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-B', '110002');
    const productA = await seedShipProduct(wh._id);
    const productB = await seedShipProduct(wh._id);
    const podA = await seedPodFor(productA._id);
    const podB = await seedPodFor(productB._id);

    const res = await paymentService.dummyProductCheckout(
      cartInput([
        { product_id: String(productA._id), pod_id: String(podA._id), quantity: 1 },
        { product_id: String(productB._id), pod_id: String(podB._id), quantity: 1 },
      ]),
      String(user._id)
    );

    const orders = await ordersFor(res.id);
    expect(orders).toHaveLength(2);
    expect(new Set(orders.map((o) => String(o.pod_id)))).toEqual(
      new Set([String(podA._id), String(podB._id)])
    );
  });

  it('splits one pod cart into a SHIP order per warehouse, each with its own delivery charge', async () => {
    const user = await seedUser();
    const whA = await seedWarehouse('WH-H', '110008');
    const whB = await seedWarehouse('WH-I', '110009');
    const prodA = await seedShipProduct(whA._id, { delivery_charge: 40 });
    const prodB = await seedShipProduct(whB._id, { delivery_charge: 60 });
    const pod = await PodModel.create({
      pod_id: `pcpod-${++seq}`,
      pod_title: 'Multi WH Pod',
      pod_hosts_id: [new Types.ObjectId()],
      club_id: new Types.ObjectId(),
      pod_description: 'd',
      pod_date_time: new Date(Date.now() + 86400_000),
      pod_type: 'PAID',
      pod_amount: 500,
      products_enabled: true,
      product_requests: [
        { product_id: prodA._id, product_name: 'A', unit_cost: 300, quantity: 10, total_cost: 3000 },
        { product_id: prodB._id, product_name: 'B', unit_cost: 300, quantity: 10, total_cost: 3000 },
      ],
    });

    const res = await paymentService.dummyProductCheckout(
      cartInput([
        { product_id: String(prodA._id), pod_id: String(pod._id), quantity: 1 },
        { product_id: String(prodB._id), pod_id: String(pod._id), quantity: 1 },
      ]),
      String(user._id)
    );

    const orders = await ordersFor(res.id);
    expect(orders).toHaveLength(2);
    const chargeByWarehouse = new Map(orders.map((o) => [o.pickup_location_id, o.shipping_charge]));
    expect(chargeByWarehouse.get('WH-H')).toBe(40);
    expect(chargeByWarehouse.get('WH-I')).toBe(60);
    // 600 products + 100 delivery (40 + 60) = 700.
    expect(res.total).toBe(700);
  });

  it('requires a delivery address when any product ships', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-C', '110003');
    const product = await seedShipProduct(wh._id);
    const pod = await seedPodFor(product._id);
    await expect(
      paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }], { shipping_address: null }),
        String(user._id)
      )
    ).rejects.toThrow(/delivery address is required/i);
  });

  it('rejects an empty cart and an invalid coupon', async () => {
    const user = await seedUser();
    await expect(paymentService.dummyProductCheckout(cartInput([]), String(user._id))).rejects.toThrow(/cart is empty/i);

    const wh = await seedWarehouse('WH-D', '110004');
    const product = await seedShipProduct(wh._id);
    const pod = await seedPodFor(product._id);
    await expect(
      paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }], { coupon_code: 'NOPE' }),
        String(user._id)
      )
    ).rejects.toThrow(/coupon/i);
  });

  it('records a FAILED payment without creating orders on simulate_failure', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-E', '110005');
    const product = await seedShipProduct(wh._id);
    const pod = await seedPodFor(product._id);
    const res = await paymentService.dummyProductCheckout(
      cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }], { simulate_failure: true }),
      String(user._id)
    );
    expect(res.status).toBe('FAILED');
    expect(await ordersFor(res.id)).toHaveLength(0);
  });

  it('opens a Razorpay sheet + PENDING payment for the live product flow (orders wait for verify)', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-G', '110007');
    const product = await seedShipProduct(wh._id);
    const pod = await seedPodFor(product._id);
    const sheet = await paymentService.createRazorpayProductCheckout(
      cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }]),
      String(user._id)
    );
    expect(sheet.order_id).toBe('order_test_1');
    expect(sheet.free).toBe(false);
    expect(sheet.total).toBe(340); // 300 product + 40 delivery
    expect(await ordersFor(sheet.payment_doc_id)).toHaveLength(0);
  });

  describe('the GST the checkout asks for', () => {
    const ratesOn = () =>
      FinanceSettingsModel.updateOne(
        { singleton_key: 'finance' },
        {
          $set: {
            gst_registered: true,
            business_gstin: '27AAAAA0000A1Z5',
            gst_pct: 18,
            'gst_setup.types.shop_product': { enabled: true, rate: 5 },
            'gst_setup.types.delivery_fee': { enabled: true, rate: 18 },
          },
        },
        { upsert: true }
      );
    const seedCart = async () => {
      const wh = await seedWarehouse('WH-GST', '110030');
      const product = await seedShipProduct(wh._id, { delivery_charge: 55 });
      const pod = await seedPodFor(product._id);
      return [{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }];
    };
    const ask = (items: any[], userId: string, over: Record<string, unknown> = {}) =>
      (paymentResolvers.Query as any).productCheckoutGst(
        {},
        { input: { items, delivery_charge: 55, ...over } },
        makeContext({ id: userId, email: 'buyer@x.com', roles: ['USER'] })
      );

    it('answers null while neither the shop nor the delivery rate is on', async () => {
      const user = await seedUser();
      expect(await ask(await seedCart(), String(user._id))).toBeNull();
    });

    it('answers exactly the rate and tax the order is then charged and invoiced with', async () => {
      await ratesOn();
      const user = await seedUser();
      const items = await seedCart();
      const quoted = await ask(items, String(user._id));
      // 300 of goods at 5% and 55 of delivery at 18%, both inside the price.
      expect(quoted.gst_amount).toBe(22.68);
      const paid = await paymentService.dummyProductCheckout(cartInput(items), String(user._id));
      expect(quoted).toEqual({ gst_pct: paid.gst_pct, gst_amount: paid.gst_amount });
    });

    it('prices the tax on what is left after the coupon', async () => {
      await ratesOn();
      await CouponModel.create({ code: 'TEN', discount_pct: 10, scope: 'GLOBAL' });
      const user = await seedUser();
      const items = await seedCart();
      const quoted = await ask(items, String(user._id), { coupon_code: 'TEN' });
      expect(quoted.gst_amount).toBe(21.25);
      const paid = await paymentService.dummyProductCheckout(cartInput(items, { coupon_code: 'TEN' }), String(user._id));
      expect(quoted).toEqual({ gst_pct: paid.gst_pct, gst_amount: paid.gst_amount });
    });

    it('refuses an empty cart once a rate is on', async () => {
      await ratesOn();
      const user = await seedUser();
      await expect(paymentService.productCheckoutGst({ items: [], delivery_charge: 0 }, String(user._id))).rejects.toThrow(
        /cart is empty/i
      );
    });
  });

  it('previews a fallback shipping quote', async () => {
    const wh = await seedWarehouse('WH-F', '110006');
    const product = await seedShipProduct(wh._id, { delivery_charge: 55 });
    const pod = await seedPodFor(product._id);
    const quote = await paymentService.productShippingQuote({
      items: [{ product_id: String(product._id), pod_id: String(pod._id), quantity: 3 }],
      delivery_pincode: '560001',
    });
    expect(quote.total).toBe(55);
    expect(quote.all_quoted).toBe(false);
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0].charge).toBe(55);
    expect(quote.lines[0].free).toBe(false);
  });

  describe('per-(pod, warehouse) shipping groups', () => {
    it('quotes + charges one group per pod even from a shared warehouse, and each order records exactly its group charge', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-POD-A', '110020');
      const productA = await seedShipProduct(wh._id, { delivery_charge: 40 });
      const productB = await seedShipProduct(wh._id, { delivery_charge: 60 });
      const podA = await seedPodFor(productA._id);
      const podB = await seedPodFor(productB._id);
      const items = [
        { product_id: String(productA._id), pod_id: String(podA._id), quantity: 1 },
        { product_id: String(productB._id), pod_id: String(podB._id), quantity: 1 },
      ];

      // Two quote lines — one per (pod, warehouse) group, each pod-tagged.
      const quote = await paymentService.productShippingQuote({ items, delivery_pincode: '560001' });
      expect(quote.lines).toHaveLength(2);
      const byPod = new Map(quote.lines.map((line: any) => [line.pod_id, line]));
      expect(byPod.get(String(podA._id))).toMatchObject({ warehouse_id: String(wh._id), charge: 40 });
      expect(byPod.get(String(podB._id))).toMatchObject({ warehouse_id: String(wh._id), charge: 60 });
      expect(quote.total).toBe(100);

      // The payment charges the sum of both groups: 600 products + 100 delivery.
      const res = await paymentService.dummyProductCheckout(cartInput(items), String(user._id));
      expect(res.total).toBe(700);

      // Each order records exactly its own group's charge; sum == charged shipping.
      const orders = await ordersFor(res.id);
      expect(orders).toHaveLength(2);
      const chargeByPod = new Map(orders.map((o) => [String(o.pod_id), o.shipping_charge]));
      expect(chargeByPod.get(String(podA._id))).toBe(40);
      expect(chargeByPod.get(String(podB._id))).toBe(60);
      expect(orders.reduce((s, o) => s + o.shipping_charge, 0)).toBe(100);
    });

    it('does NOT merge the same product across pods for the free-delivery threshold', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-POD-B', '110021');
      const product = await seedShipProduct(wh._id, { free_delivery_above: 500, delivery_charge: 40 });
      const podA = await seedPodFor(product._id, 300);
      const podB = await seedPodFor(product._id, 300);

      // ₹300 + ₹300 across two pods would pool to ₹600 ≥ ₹500 — but each pod
      // ships separately, and each ₹300 line misses the threshold on its own.
      const res = await paymentService.dummyProductCheckout(
        cartInput([
          { product_id: String(product._id), pod_id: String(podA._id), quantity: 1 },
          { product_id: String(product._id), pod_id: String(podB._id), quantity: 1 },
        ]),
        String(user._id)
      );
      expect(res.total).toBe(680); // 600 products + 40 + 40 delivery

      const orders = await ordersFor(res.id);
      expect(orders).toHaveLength(2);
      for (const order of orders) expect(order.shipping_charge).toBe(40);
    });

    it('keeps a qualifying group free while charging the other group in the same payment', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-POD-C', '110022');
      const freeProduct = await seedShipProduct(wh._id, { free_delivery_above: 500 });
      const paidProduct = await seedShipProduct(wh._id, { delivery_charge: 40 });
      const freePod = await seedPodFor(freeProduct._id, 300);
      const paidPod = await seedPodFor(paidProduct._id, 300);

      // freePod: 2 × ₹300 = ₹600 ≥ ₹500 → its group ships free; paidPod pays ₹40.
      const res = await paymentService.dummyProductCheckout(
        cartInput([
          { product_id: String(freeProduct._id), pod_id: String(freePod._id), quantity: 2 },
          { product_id: String(paidProduct._id), pod_id: String(paidPod._id), quantity: 1 },
        ]),
        String(user._id)
      );
      expect(res.total).toBe(940); // 900 products + 40 delivery

      const orders = await ordersFor(res.id);
      const chargeByPod = new Map(orders.map((o) => [String(o.pod_id), o.shipping_charge]));
      expect(chargeByPod.get(String(freePod._id))).toBe(0);
      expect(chargeByPod.get(String(paidPod._id))).toBe(40);
    });
  });

  describe('free-delivery threshold (free_delivery_above)', () => {
    it('waives the warehouse delivery charge when the line meets the product threshold', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-FREE-A', '110010');
      const product = await seedShipProduct(wh._id, { free_delivery_above: 500 });
      const pod = await seedPodFor(product._id, 300);

      // 2 × ₹300 = ₹600 ≥ ₹500 → products only, no delivery charge.
      const res = await paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }]),
        String(user._id)
      );
      expect(res.total).toBe(600);

      const orders = await ordersFor(res.id);
      expect(orders).toHaveLength(1);
      expect(orders[0].shipping_charge).toBe(0);
      expect(orders[0].total).toBe(orders[0].items_total);
    });

    it('still charges delivery while the line is below the threshold', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-FREE-B', '110011');
      const product = await seedShipProduct(wh._id, { free_delivery_above: 500 });
      const pod = await seedPodFor(product._id, 300);

      // 1 × ₹300 = ₹300 < ₹500 → the ₹40 fallback delivery applies.
      const res = await paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }]),
        String(user._id)
      );
      expect(res.total).toBe(340);
      const orders = await ordersFor(res.id);
      expect(orders[0].shipping_charge).toBe(40);
    });

    it('qualifies from the pod snapshot price the buyer is charged, not the live product price', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-SNAP-A', '110014');
      // Live product price ₹300 (2 × 300 = 600 ≥ 500 would be free) — but the
      // pod snapshot the buyer is actually charged is ₹200 (2 × 200 = 400 < 500).
      const product = await seedShipProduct(wh._id, { free_delivery_above: 500 });
      const pod = await seedPodFor(product._id, 200);

      const res = await paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }]),
        String(user._id)
      );
      expect(res.total).toBe(440); // 400 charged products + 40 delivery

      const orders = await ordersFor(res.id);
      expect(orders).toHaveLength(1);
      expect(orders[0].shipping_charge).toBe(40);
    });

    it('waives delivery when the snapshot price qualifies even though the live price would not', async () => {
      const user = await seedUser();
      const wh = await seedWarehouse('WH-SNAP-B', '110015');
      // Live ₹100 (2 × 100 = 200 < 500) — but the buyer is charged the ₹300
      // snapshot (2 × 300 = 600 ≥ 500), so delivery is free.
      const product = await seedShipProduct(wh._id, { unit_cost: 100, free_delivery_above: 500 });
      const pod = await seedPodFor(product._id, 300);

      const res = await paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }]),
        String(user._id)
      );
      expect(res.total).toBe(600); // snapshot products only, no delivery

      const orders = await ordersFor(res.id);
      expect(orders[0].shipping_charge).toBe(0);
    });

    it('previews per-warehouse free vs charged lines in the shipping quote', async () => {
      const whFree = await seedWarehouse('WH-FREE-C', '110012');
      const whPaid = await seedWarehouse('WH-FREE-D', '110013');
      const freeProduct = await seedShipProduct(whFree._id, { free_delivery_above: 300 });
      const paidProduct = await seedShipProduct(whPaid._id, { delivery_charge: 40 });
      const pod = await PodModel.create({
        pod_id: `pcpod-${++seq}`,
        pod_title: 'Free vs paid pod',
        pod_hosts_id: [new Types.ObjectId()],
        club_id: new Types.ObjectId(),
        pod_description: 'd',
        pod_date_time: new Date(Date.now() + 86400_000),
        pod_type: 'PAID',
        pod_amount: 500,
        products_enabled: true,
        product_requests: [
          { product_id: freeProduct._id, product_name: 'F', unit_cost: 300, quantity: 10, total_cost: 3000 },
          { product_id: paidProduct._id, product_name: 'P', unit_cost: 300, quantity: 10, total_cost: 3000 },
        ],
      });

      const quote = await paymentService.productShippingQuote({
        items: [
          { product_id: String(freeProduct._id), pod_id: String(pod._id), quantity: 1 },
          { product_id: String(paidProduct._id), pod_id: String(pod._id), quantity: 1 },
        ],
        delivery_pincode: '560001',
      });
      expect(quote.total).toBe(40);
      expect(quote.lines).toHaveLength(2);
      const byWarehouse = new Map(quote.lines.map((line: any) => [line.warehouse_id, line]));
      expect(byWarehouse.get(String(whFree._id))).toMatchObject({ charge: 0, quoted: true, free: true });
      expect(byWarehouse.get(String(whPaid._id))).toMatchObject({ charge: 40, quoted: false, free: false });
    });
  });
});

describe('payment-receipt-product', () => {
  beforeEach(enableProducts);

  it('names the order and what was in it, not the checkout description', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-RCPT', '110009');
    const product = await seedShipProduct(wh._id);
    const pod = await seedPodFor(product._id);

    const res = await paymentService.dummyProductCheckout(
      cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 2 }]),
      String(user._id)
    );

    const receipt = await receiptForPayment(res.payment_id);
    // A PRODUCT payment takes the product receipt — the one thing the single
    // `payment-receipt` could never say was WHICH order it was paying for.
    expect(receipt.template).toBe('payment-receipt-product');

    const orders = await ordersFor(res.id);
    expect(orders).toHaveLength(1);
    expect(receipt.vars.order_no).toBe(orders[0].order_no);
    // The pod's snapshot name, which is what the order line was written with.
    expect(receipt.vars.items).toBe('Shipped Item × 2');
    expect(receipt.vars.orders_url.endsWith('/orders')).toBe(true);
  });
});

describe('product checkout — only live brands sell', () => {
  beforeEach(enableProducts);

  const seedBrand = (over: Record<string, unknown>) =>
    EcommBrandModel.create({
      owner_user_id: new Types.ObjectId(),
      brand_name: `Checkout Brand ${++seq}`,
      status: 'APPROVED',
      is_active: true,
      ...over,
    });

  it('refuses a stale cart line from an approved brand whose integrations are still pending', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-PENDING', '110010');
    // Approved, but Razorpay is not connected: not live, so it must not sell.
    const brand = await seedBrand({ integrations: { shiprocket: { connected: true } } });
    expect(brand.live).toBe(false);
    const product = await seedShipProduct(wh._id, { ownership: 'BRAND', brand_id: brand._id });
    const pod = await seedPodFor(product._id);

    await expect(
      paymentService.dummyProductCheckout(
        cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }]),
        String(user._id),
      ),
    ).rejects.toThrow('Shipped Item is currently unavailable');
    expect(await ProductOrderModel.countDocuments()).toBe(0);
  });

  it('sells the same line once the brand is live', async () => {
    const user = await seedUser();
    const wh = await seedWarehouse('WH-LIVE', '110011');
    const brand = await seedBrand({
      integrations: { shiprocket: { connected: true }, razorpay: { connected: true } },
    });
    expect(brand.live).toBe(true);
    const product = await seedShipProduct(wh._id, { ownership: 'BRAND', brand_id: brand._id });
    const pod = await seedPodFor(product._id);

    const res = await paymentService.dummyProductCheckout(
      cartInput([{ product_id: String(product._id), pod_id: String(pod._id), quantity: 1 }]),
      String(user._id),
    );

    expect(res.target_type).toBe('PRODUCT');
    expect(await ordersFor(res.id)).toHaveLength(1);
  });
});
