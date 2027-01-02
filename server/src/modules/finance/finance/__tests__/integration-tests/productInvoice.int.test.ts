jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/payout/product-invoice.pdf', () => ({
  generateProductInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
}));

import { Types } from 'mongoose';
import { sendSellerPayoutInvoice, type SellerPayment } from '../../productInvoice.service';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { UserModel } from '@modules/access/user/user.model';
import { sendEmail } from '@services/email/email.service';
import { generateProductInvoicePdf } from '@services/payout/product-invoice.pdf';

const mockSend = sendEmail as jest.Mock;
const mockPdf = generateProductInvoicePdf as jest.Mock;

let seq = 0;

const financeSettings = {
  default_product_commission_pct: 5,
  currency_symbol: '₹',
  business_name: 'Duncit',
  business_address: '',
  business_gstin: '',
  invoice_logo_url: '',
  invoice_templates: {
    product: { label: 'PRODUCT INVOICE', terms: '', footer: '', note: '' },
  },
};

async function seedSeller(email: string | null) {
  return UserModel.create({
    auth: email ? { email } : {},
    profile: { first_name: 'Seller' },
  });
}

/** The approved release the invoice is raised for. */
const paidTo = (sellerId: unknown, paid: number, over: Partial<SellerPayment> = {}): SellerPayment => ({
  sellerId: String(sellerId),
  paid,
  approvalType: 'FULL',
  reason: '',
  ...over,
});

async function seedProduct(overrides: Record<string, unknown>) {
  return InventoryProductModel.create({
    product_name: `Product ${++seq}`,
    sku: `SKU-${seq}-${Date.now().toString(36).toUpperCase()}`,
    unit_cost: 100,
    ...overrides,
  });
}

/**
 * What was actually SOLD on the pod.
 *
 * An invoice is raised on sales, not on the reservation: a product the host
 * asked for and nobody bought was released back to the brand's sellable pool
 * at completion, so there is nothing to pay a seller for. The pod's
 * `product_requests` say what was stocked; these order lines say what left.
 */
async function seedSale(
  podId: Types.ObjectId,
  lines: { product_id: Types.ObjectId; name: string; qty: number; unit_cost: number }[]
) {
  return ProductOrderModel.create({
    order_no: `ORD-${++seq}-${Date.now().toString(36).toUpperCase()}`,
    buyer_id: new Types.ObjectId(),
    payment_id: new Types.ObjectId(),
    pod_id: podId,
    items_total: lines.reduce((sum, l) => sum + l.unit_cost * l.qty, 0),
    total: lines.reduce((sum, l) => sum + l.unit_cost * l.qty, 0),
    fulfilment_method: 'PICKUP',
    line_items: lines.map((l) => ({ ...l, gross: l.unit_cost * l.qty })),
  });
}

beforeEach(() => {
  mockSend.mockClear();
  mockPdf.mockClear();
});

describe('sendSellerPayoutInvoice (brand → product → default commission chain)', () => {
  it('sends nothing to a seller who sold nothing on the pod', async () => {
    await sendSellerPayoutInvoice({ pod_title: 'Empty', product_requests: [] }, financeSettings, paidTo(new Types.ObjectId(), 10));
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('applies the brand override over the product pct and the global default', async () => {
    const seller = await seedSeller(`seller${++seq}@x.com`);
    const brand = await EcommBrandModel.create({
      owner_user_id: seller._id,
      brand_name: 'Override Brand',
      product_commission_pct: 20,
    });
    // Brand override (20%) beats the product's own 8%.
    const withBrand = await seedProduct({
      brand_id: brand._id,
      commission_pct: 8,
      listing_submitted_by_id: String(seller._id),
      listing_submitted_by_name: 'Seller',
    });
    // No brand → the product's own pct (8%).
    const productPct = await seedProduct({
      commission_pct: 8,
      listing_submitted_by_id: String(seller._id),
      listing_submitted_by_name: 'Seller',
    });

    const pod = {
      _id: new Types.ObjectId(),
      pod_title: 'Market Pod',
      product_requests: [
        { product_id: withBrand._id, product_name: 'A', quantity: 1, unit_cost: 100, total_cost: 100 },
        { product_id: productPct._id, product_name: 'B', quantity: 1, unit_cost: 100, total_cost: 100 },
        { product_id: new Types.ObjectId(), product_name: 'Ghost', quantity: 1, unit_cost: 10 }, // unknown → skipped
      ],
    };
    // Both stocked products sold one unit each; the Ghost is unknown either way.
    await seedSale(pod._id, [
      { product_id: withBrand._id as Types.ObjectId, name: 'A', qty: 1, unit_cost: 100 },
      { product_id: productPct._id as Types.ObjectId, name: 'B', qty: 1, unit_cost: 100 },
    ]);
    await sendSellerPayoutInvoice(pod, financeSettings, paidTo(seller._id, 172));

    expect(mockSend).toHaveBeenCalledTimes(1);
    const pdfArgs = mockPdf.mock.calls[0][0];
    const lineA = pdfArgs.items.find((l: any) => l.name === 'A');
    const lineB = pdfArgs.items.find((l: any) => l.name === 'B');
    expect(lineA.commission_pct).toBe(20); // brand override wins
    expect(lineA.commission).toBe(20);
    expect(lineA.net).toBe(80);
    expect(lineB.commission_pct).toBe(8); // product pct
    expect(pdfArgs.gross_total).toBe(200);
    expect(pdfArgs.commission_total).toBe(28);
    expect(pdfArgs.net_total).toBe(172);
  });

  it('falls back to the global default and skips sellers without email', async () => {
    const noEmail = await seedSeller(null);
    // Legacy raw doc with commission_pct 0 (schema min is 5, so insert raw)
    // and no brand → global default 5% applies.
    const rawId = new Types.ObjectId();
    await InventoryProductModel.collection.insertOne({
      _id: rawId,
      product_name: 'Legacy',
      sku: `RAW-${Date.now().toString(36).toUpperCase()}`,
      unit_cost: 100,
      commission_pct: 0,
      brand_id: null,
      listing_submitted_by_id: String(noEmail._id),
      listing_submitted_by_name: 'NoMail',
    });

    const podId = new Types.ObjectId();
    await seedSale(podId, [{ product_id: rawId, name: 'Legacy', qty: 2, unit_cost: 100 }]);
    await sendSellerPayoutInvoice(
      {
        _id: podId,
        pod_title: 'Legacy Pod',
        product_requests: [{ product_id: rawId, product_name: 'Legacy', quantity: 2, unit_cost: 100 }],
      },
      financeSettings,
      paidTo(noEmail._id, 190)
    );
    // Seller has no email → invoice skipped entirely.
    expect(mockSend).not.toHaveBeenCalled();

    // Same product, seller WITH email → default 5% on gross 200 (qty fallback).
    const seller = await seedSeller(`seller${++seq}@x.com`);
    await InventoryProductModel.collection.updateOne(
      { _id: rawId },
      { $set: { listing_submitted_by_id: String(seller._id) } }
    );
    await sendSellerPayoutInvoice(
      {
        _id: podId,
        pod_title: 'Legacy Pod',
        product_requests: [{ product_id: rawId, product_name: 'Legacy', quantity: 2, unit_cost: 100 }],
      },
      financeSettings,
      paidTo(seller._id, 190)
    );
    expect(mockSend).toHaveBeenCalledTimes(1);
    const pdfArgs = mockPdf.mock.calls[0][0];
    expect(pdfArgs.items[0].commission_pct).toBe(5);
    expect(pdfArgs.items[0].gross).toBe(200); // two units actually sold
    expect(pdfArgs.items[0].commission).toBe(10);
  });

  it('hands a mail failure to its caller', async () => {
    const seller = await seedSeller(`seller${++seq}@x.com`);
    const product = await seedProduct({
      commission_pct: 10,
      listing_submitted_by_id: String(seller._id),
      listing_submitted_by_name: 'Seller',
    });
    const podId = new Types.ObjectId();
    await seedSale(podId, [{ product_id: product._id as Types.ObjectId, name: 'X', qty: 1, unit_cost: 50 }]);
    mockSend.mockRejectedValueOnce(new Error('smtp down'));
    await expect(
      sendSellerPayoutInvoice(
        {
          _id: podId,
          pod_title: 'Flaky Pod',
          product_requests: [{ product_id: product._id, product_name: 'X', quantity: 1, unit_cost: 50, total_cost: 50 }],
        },
        financeSettings,
        paidTo(seller._id, 45)
      )
    ).rejects.toThrow('smtp down');
  });

  it.each([
    ['takes GST on top of the commission off the estimated payout', true, 7.2, 152.8],
    ['leaves the payout alone when the GST is inside the commission', false, 0, 160],
  ])('%s', async (_case, onTop, commissionGst, payable) => {
    const seller = await seedSeller(`seller${++seq}@x.com`);
    const brand = await EcommBrandModel.create({
      owner_user_id: seller._id,
      brand_name: 'Taxed Brand',
      product_commission_pct: 20,
    });
    const product = await seedProduct({
      brand_id: brand._id,
      listing_submitted_by_id: String(seller._id),
      listing_submitted_by_name: 'Seller',
    });
    const podId = new Types.ObjectId();
    await seedSale(podId, [{ product_id: product._id as Types.ObjectId, name: 'A', qty: 2, unit_cost: 100 }]);

    // Less than the invoice's own figure, as when tax is withheld from the credit.
    const paid = payable - 1;
    await sendSellerPayoutInvoice(
      {
        _id: podId,
        pod_title: 'Taxed Pod',
        product_requests: [{ product_id: product._id, product_name: 'A', quantity: 2, unit_cost: 100 }],
      },
      {
        ...financeSettings,
        gst_registered: true,
        business_gstin: '27AAAAA0000A1Z5',
        gst_setup: {
          types: { platform_commission: { enabled: true, rate: 18 } },
          commission_sac: '998599',
          commission_gst_on_top: onTop,
        },
      },
      paidTo(seller._id, paid, { approvalType: 'PARTIAL', reason: 'Tax withheld' })
    );

    expect(mockPdf.mock.calls[0][0]).toMatchObject({
      commission_total: 40,
      commission_gst: commissionGst,
      net_total: payable,
    });
    expect(mockSend.mock.calls[0][0].vars).toMatchObject({
      gst_amount: `₹${commissionGst.toFixed(2)}`,
      payout_amount: `₹${paid.toFixed(2)}`,
      approval_type: 'PARTIAL',
      reason: 'Tax withheld',
    });
  });
});
