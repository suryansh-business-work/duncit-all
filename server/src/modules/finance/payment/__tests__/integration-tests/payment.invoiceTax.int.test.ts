/**
 * What a tax invoice states beyond the money: place of supply, delivery
 * address, HSN codes and untaxed deposits, all read off what is stored.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { StoreProductModel } from '@modules/commerce/store/storeProduct.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { buildInvoiceItems, invoiceDataForPayment } from '../../payment.invoice';
import {
  invoiceDeliveryLines,
  invoiceHsnCodes,
  invoiceNonTaxable,
  invoicePlaceOfSupply,
} from '../../payment.invoiceTax';
import type { IPayment } from '../../payment.model';

const GSTIN = '09ABCDE1234F1Z5';

const pay = (over: Record<string, unknown> = {}) =>
  ({
    payment_id: 'pay_1',
    invoice_no: 'DUN/2627/000001',
    created_at: new Date('2027-01-01T00:00:00Z'),
    user_name: 'Riya',
    user_email: 'riya@example.test',
    billing: { line1: '12 MG Road', pincode: '411001', city: 'Pune', state: 'Maharashtra', gstin: '27ABCDE1234F1Z5' },
    target_type: 'POD',
    description: 'Pod booking',
    subtotal: 1000,
    gst_pct: 18,
    gst_amount: 180,
    total: 1180,
    metadata: {},
    ...over,
  }) as unknown as IPayment;

/** A stored pod, with the fields its unique index reads. */
const insertPod = (_id: Types.ObjectId, over: Record<string, unknown> = {}) =>
  PodModel.collection.insertOne({ _id, club_id: _id, pod_id: _id.toHexString(), ...over });

/** A pod held at a venue in `state` (or with only a state code). */
async function podAt(venue: { state?: string; state_code?: string }): Promise<string> {
  const venueId = new Types.ObjectId();
  const podId = new Types.ObjectId();
  await VenueModel.collection.insertOne({ _id: venueId, ...venue });
  await insertPod(podId, { venue_id: venueId });
  return podId.toHexString();
}

const seedSettings = (business_gstin: string) =>
  FinanceSettingsModel.collection.insertOne({
    singleton_key: 'finance',
    business_name: 'Duncit',
    business_gstin,
    invoice_label: 'TAX INVOICE',
    updated_at: new Date(),
  });

describe('invoicePlaceOfSupply', () => {
  it('is where shipped goods are delivered', async () => {
    const doc = pay({ metadata: { shipping_address: { state: 'Goa' } } });
    expect(await invoicePlaceOfSupply(doc)).toBe('Goa');
  });

  it('is the state of the venue the pod is held at', async () => {
    const pod_id = await podAt({ state: 'Uttar Pradesh' });
    expect(await invoicePlaceOfSupply(pay({ pod_id }))).toBe('Uttar Pradesh');
  });

  it("reads the venue's state code when its state is not one we know, and the pod a product line names", async () => {
    const pod_id = await podAt({ state: 'Gomti Nagar', state_code: 'UP' });
    const doc = pay({ pod_id: null, metadata: { product_lines: [{ pod_id: '' }, { pod_id }] } });
    expect(await invoicePlaceOfSupply(doc)).toBe('UP');
  });

  it("falls back to the buyer's state for a pod with no venue, no venue state, or no pod", async () => {
    const online = new Types.ObjectId();
    await insertPod(online);
    const blank = await podAt({ state: '' });
    for (const pod_id of [online.toHexString(), blank, new Types.ObjectId().toHexString(), null]) {
      expect(await invoicePlaceOfSupply(pay({ pod_id }))).toBe('Maharashtra');
    }
    expect(await invoicePlaceOfSupply(pay({ billing: undefined, metadata: undefined }))).toBe('');
  });

  it("logs a failed venue read and falls back to the buyer's state", async () => {
    const warn = jest.spyOn(logs.server, 'warn');
    const read = jest.spyOn(PodModel, 'findById').mockImplementationOnce(() => {
      throw new Error('down');
    });

    expect(await invoicePlaceOfSupply(pay({ pod_id: new Types.ObjectId().toHexString() }))).toBe('Maharashtra');
    expect(warn).toHaveBeenCalledWith('payment', 'invoicePlaceOfSupply', expect.objectContaining({ paymentId: 'pay_1' }));
    read.mockRestore();
  });
});

describe('invoiceDeliveryLines', () => {
  const shipping = { line1: '5 Beach Road', city: 'Panaji', state: 'Goa', pincode: '403001' };

  it('is the delivery address when it differs from the billing one', () => {
    expect(invoiceDeliveryLines(pay({ metadata: { shipping_address: shipping } }))).toEqual([
      '5 Beach Road',
      'Panaji',
      'Goa',
      '403001',
    ]);
    expect(invoiceDeliveryLines(pay({ billing: undefined, metadata: { shipping_address: shipping } }))).toHaveLength(4);
  });

  it('is empty without a delivery address, or when it is the billing address', () => {
    expect(invoiceDeliveryLines(pay())).toEqual([]);
    expect(
      invoiceDeliveryLines(pay({ metadata: { shipping_address: { line1: ' 12 MG Road ', pincode: '411001' } } }))
    ).toEqual([]);
  });
});

describe('invoiceHsnCodes', () => {
  const lines = (...ids: string[]) => ({ metadata: { product_lines: ids.map((product_id) => ({ product_id })) } });

  it('reads the codes of both the pod shop and the store products, skipping products without one', async () => {
    const [stocked, store, uncoded] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
    await InventoryProductModel.collection.insertOne({ _id: stocked, hsn_code: '6912', sku: 'A' });
    await InventoryProductModel.collection.insertOne({ _id: uncoded, hsn_code: '', sku: 'B' });
    await StoreProductModel.collection.insertOne({ _id: store, hsn_code: '2309', sku: 'C' });

    const codes = await invoiceHsnCodes(
      pay(lines(stocked.toHexString(), store.toHexString(), uncoded.toHexString(), 'not-an-id'))
    );

    expect([...codes]).toEqual([
      [stocked.toHexString(), '6912'],
      [store.toHexString(), '2309'],
    ]);
  });

  it('takes the code frozen on a store line at checkout over what the product says today', async () => {
    const id = new Types.ObjectId();
    await StoreProductModel.collection.insertOne({ _id: id, hsn_code: '9999', sku: 'D' });
    const find = jest.spyOn(StoreProductModel, 'find');

    const codes = await invoiceHsnCodes(
      pay({ metadata: { product_lines: [{ product_id: id.toHexString(), hsn_code: '2309' }] } })
    );

    expect([...codes]).toEqual([[id.toHexString(), '2309']]);
    expect(find).not.toHaveBeenCalled();
  });

  it('keeps the frozen codes when reading the other products fails', async () => {
    const [frozen, other] = [new Types.ObjectId().toHexString(), new Types.ObjectId().toHexString()];
    const find = jest.spyOn(StoreProductModel, 'find').mockImplementationOnce(() => {
      throw new Error('down');
    });

    const codes = await invoiceHsnCodes(
      pay({ metadata: { product_lines: [{ product_id: frozen, hsn_code: '9503' }, { product_id: other }] } })
    );

    expect([...codes]).toEqual([[frozen, '9503']]);
    find.mockRestore();
  });

  it('reads nothing for a bill with no products', async () => {
    const find = jest.spyOn(InventoryProductModel, 'find');
    expect((await invoiceHsnCodes(pay())).size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });

  it('logs a failed read and still answers, so the invoice goes out', async () => {
    const warn = jest.spyOn(logs.server, 'warn');
    const find = jest.spyOn(StoreProductModel, 'find').mockImplementationOnce(() => {
      throw new Error('down');
    });

    expect((await invoiceHsnCodes(pay(lines(new Types.ObjectId().toHexString())))).size).toBe(0);
    expect(warn).toHaveBeenCalledWith('payment', 'invoiceHsnCodes', expect.objectContaining({ paymentId: 'pay_1' }));
    find.mockRestore();
  });
});

describe('invoiceNonTaxable', () => {
  it('is the rental deposit only when the venue did not tax it', () => {
    expect(invoiceNonTaxable(pay({ metadata: { rental_deposit_gst: false, rental_deposit_total: 300 } }))).toBe(300);
    expect(invoiceNonTaxable(pay({ metadata: { rental_deposit_gst: false } }))).toBe(0);
    expect(invoiceNonTaxable(pay({ metadata: { rental_deposit_gst: true, rental_deposit_total: 300 } }))).toBe(0);
    expect(invoiceNonTaxable(pay({ metadata: undefined }))).toBe(0);
  });
});

describe('invoiceDataForPayment', () => {
  const product = new Types.ObjectId().toHexString();
  const bought = { product_lines: [{ product_id: product, name: 'Clay mug', gross: 500, quantity: 1 }] };

  it('gathers everything a tax invoice states once the business has a GSTIN', async () => {
    await seedSettings(GSTIN);
    await InventoryProductModel.collection.insertOne({ _id: new Types.ObjectId(product), hsn_code: '6912', sku: 'A' });
    const pod_id = await podAt({ state: 'Uttar Pradesh' });

    const data = await invoiceDataForPayment(
      pay({ pod_id, metadata: { ...bought, ticket_amount: 500, ticket_gross: 500 } }),
      { paymentMethod: 'Razorpay' }
    );

    expect(data).toMatchObject({
      invoice_label: 'TAX INVOICE',
      business_gstin: GSTIN,
      customer_gstin: '27ABCDE1234F1Z5',
      customer_state: 'Maharashtra',
      place_of_supply: 'Uttar Pradesh',
      non_taxable: 0,
      deliver_to_lines: [],
    });
    expect(data.items.map((item) => [item.description, item.hsn])).toEqual([
      ['Pod booking', undefined],
      ['Clay mug', '6912'],
    ]);
  });

  it('is a plain invoice that names no GSTIN when tax was charged but the business has none', async () => {
    await seedSettings('');

    const data = await invoiceDataForPayment(pay({ billing: { state: '' } }), { paymentMethod: 'Razorpay' });

    expect(data).toMatchObject({ invoice_label: 'INVOICE', business_gstin: '', place_of_supply: '', gst_amount: 180 });
    expect(data.customer_gstin).toBeUndefined();
    expect(data.customer_state).toBeUndefined();
  });

  it('lists only the goods on a shop order, with no empty ticket line above them', () => {
    const lines = [
      { name: 'Rope toy', gross: 300, quantity: 2 },
      { name: 'Dog food', gross: 449, quantity: 1 },
    ];
    for (const source of ['store_checkout', 'app_product_checkout']) {
      const items = buildInvoiceItems(
        pay({ target_type: 'PRODUCT', description: 'Pet store order', metadata: { source, product_lines: lines } })
      );
      expect(items.map((item) => item.description)).toEqual(['Rope toy', 'Dog food']);
      expect(items.reduce((sum, item) => sum + item.amount, 0)).toBeCloseTo(1000, 2);
    }
  });

  it('keeps the HSN off a line with none on file', () => {
    const items = buildInvoiceItems(pay({ metadata: bought }), undefined, new Map());
    expect(items.some((item) => 'hsn' in item)).toBe(false);
  });
});
