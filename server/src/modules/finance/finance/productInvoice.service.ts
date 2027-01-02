import { Types } from 'mongoose';
import { commissionOverride } from '@modules/finance/finance/commissionOverride';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodShopReturnModel } from '@modules/commerce/podShopReturn/podShopReturn.model';
import { UserModel } from '@modules/access/user/user.model';
import { sendEmail } from '@services/email/email.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { generateProductInvoicePdf, type ProductInvoiceLine } from '@services/payout/product-invoice.pdf';
import { nextInvoiceNumber } from './finance.model';
import { commissionChargeOf } from './commissionInvoice.service';
import { appDate } from '@utils/app-time';
import { round2, toPaise } from '@utils/money';

const clampPct = (n: number) => Math.min(100, Math.max(0, Number(n) || 0));

export interface SellerBucket {
  name: string;
  lines: ProductInvoiceLine[];
}

/** What one seller's approved release actually credited to their wallet. */
export interface SellerPayment {
  sellerId: string;
  paid: number;
  approvalType: 'FULL' | 'PARTIAL';
  /** Why less than the request was paid; blank on a full approval. */
  reason: string;
}

/**
 * What a seller is owed for a pod: gross taken at the door minus the Duncit
 * commission on it.
 *
 * ONE definition, because the same three numbers are now billed to the seller
 * on their product invoice AND credited to their wallet by the ECOMM_PAYMENT
 * release. Computing them twice is exactly how an invoice comes to quote money
 * that was never paid.
 */
export function sellerTotals(bucket: SellerBucket) {
  const gross_total = round2(bucket.lines.reduce((s, l) => s + l.gross, 0));
  const commission_total = round2(bucket.lines.reduce((s, l) => s + l.commission, 0));
  return { gross_total, commission_total, net_total: round2(gross_total - commission_total) };
}

interface SoldTotals {
  qty: number;
  gross: number;
}

// The invoice pays what was actually SOLD, at the prices buyers actually
// paid: the pod's product orders carry the exact line items (variant pricing
// included). The request's own quantity/total_cost is the STOCKED snapshot —
// billing it paid sellers for units that never sold and went straight back
// into their own sellable inventory. A cancelled order and a refunded return
// went back to the buyer, so neither is a sale.
async function collectSoldByProduct(podId: any) {
  const orders = await ProductOrderModel.find({ pod_id: podId, cancelled_at: null }).select('line_items').lean();
  const soldByProduct = new Map<string, SoldTotals>();
  for (const order of orders) {
    for (const item of order.line_items ?? []) {
      const key = String(item.product_id);
      const prev = soldByProduct.get(key) ?? { qty: 0, gross: 0 };
      prev.qty += Number(item.qty) || 0;
      prev.gross += Number(item.gross) || 0;
      soldByProduct.set(key, prev);
    }
  }
  const returns = await PodShopReturnModel.find({ order_id: { $in: orders.map((order) => order._id) }, status: 'REFUNDED' })
    .select('items')
    .lean();
  for (const item of returns.flatMap((ret) => ret.items)) {
    const sold = soldByProduct.get(String(item.product_id));
    if (!sold) continue;
    sold.qty -= item.qty;
    sold.gross -= item.unit_cost * item.qty;
  }
  return soldByProduct;
}

function productCommissionPct(p: any, brandPctById: Map<string, number | null>, fs: any) {
  const brandPct = p.brand_id ? brandPctById.get(String(p.brand_id)) : null;
  return clampPct(brandPct ?? (p.commission_pct || fs.default_product_commission_pct));
}

function buildSellerBuckets(
  requests: any[],
  byId: Map<string, any>,
  brandPctById: Map<string, number | null>,
  soldByProduct: Map<string, SoldTotals>,
  fs: any
) {
  const bySeller = new Map<string, SellerBucket>();
  for (const r of requests) {
    const p = byId.get(String(r.product_id));
    const sellerId = p?.listing_submitted_by_id;
    if (!sellerId) continue;
    // Nothing sold → nothing to pay out; the unsold reservation was released
    // back to the brand's sellable pool at completion.
    const sold = soldByProduct.get(String(r.product_id));
    if (!sold || sold.qty <= 0) continue;
    const commissionPct = productCommissionPct(p, brandPctById, fs);
    const gross = round2(sold.gross);
    const commission = round2((gross * commissionPct) / 100);
    const bucket: SellerBucket = bySeller.get(sellerId) ?? { name: p.listing_submitted_by_name || 'Seller', lines: [] };
    bucket.lines.push({
      name: r.product_name,
      qty: sold.qty,
      // The effective per-unit price buyers paid (variant prices can differ
      // from the request's base unit cost).
      unit_cost: round2(gross / sold.qty),
      gross,
      commission_pct: commissionPct,
      commission,
      net: round2(gross - commission),
    });
    bySeller.set(sellerId, bucket);
  }
  return bySeller;
}

async function sendSellerInvoice(payment: SellerPayment, bucket: SellerBucket, pod: any, fs: any) {
  const { sellerId } = payment;
  const tmpl = fs.invoice_templates.product;
  const cur = fs.currency_symbol;
  // The phone fields are selected because this seller now also gets a
  // WhatsApp: the funnel reads the number off this document, so a narrower
  // projection skips every send silently.
  const seller = await UserModel.findById(sellerId).select(
    'auth.email profile.first_name profile.last_name auth.phone communication.whatsapp'
  );
  const email = seller?.auth?.email;
  if (!email) return;
  const name = [seller?.profile?.first_name, seller?.profile?.last_name].filter(Boolean).join(' ').trim() || bucket.name;
  const { gross_total, commission_total, net_total } = sellerTotals(bucket);
  // GST charged on top of the commission comes out of this payout too, when it is approved.
  const charge = await commissionChargeOf(
    {
      pod_id: pod._id,
      host_user_id: new Types.ObjectId(sellerId),
      beneficiary_name: name,
      amount_requested: net_total,
      sale_gross_amount: gross_total,
      sale_commission_amount: commission_total,
    },
    fs
  );
  const commission_gst = (charge?.onTop ?? 0) / 100;
  const payable = (toPaise(net_total) - toPaise(commission_gst)) / 100;
  const invoice_no = await nextInvoiceNumber();
  // One instant for both the PDF and the WhatsApp, so the seller cannot read
  // two different invoice dates for the same payout.
  const invoice_date = new Date();
  const pdf = await generateProductInvoicePdf({
    title: tmpl.label,
    invoice_no,
    invoice_date,
    pod_title: pod.pod_title,
    seller_name: name,
    seller_email: email,
    business_name: fs.business_name,
    business_address: fs.business_address,
    business_gstin: fs.business_gstin,
    currency_symbol: cur,
    items: bucket.lines,
    gross_total,
    commission_total,
    commission_gst,
    net_total: payable,
    invoice_logo_url: fs.invoice_logo_url,
    invoice_terms: tmpl.terms,
    invoice_footer_note: tmpl.footer,
  });
  await sendEmail({
    to: email,
    subject: `${tmpl.label} · ${pod.pod_title}`,
    template: 'payout-statement',
    category: 'billing',
    vars: {
      name,
      pod_title: pod.pod_title,
      statement_type: 'product invoice',
      venue_bill: `${cur}${gross_total.toFixed(2)}`,
      gst_amount: `${cur}${commission_gst.toFixed(2)}`,
      duncit_label: 'Duncit Commission',
      duncit_amount: `${cur}${commission_total.toFixed(2)}`,
      payout_label: 'Your Payout',
      payout_amount: `${cur}${payment.paid.toFixed(2)}`,
      approval_type: payment.approvalType,
      reason: payment.reason || (tmpl.note ?? ''),
    },
    attachments: [
      {
        filename: `product-invoice-${invoice_no.replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`,
        content: pdf,
        contentType: 'application/pdf',
      },
    ],
  });
  await whatsappService.send({
    event: 'ECOMM_PAYMENT_SENT',
    entityId: String(pod._id),
    user: seller,
    name,
    params: [
      name,
      bucket.lines.map((line) => line.name).join(', '),
      invoice_no,
      appDate(invoice_date),
      // The money template prints the rupee sign itself.
      payment.paid.toFixed(2),
    ],
  });
}

/**
 * What every seller on this pod actually sold, keyed by their user id.
 *
 * Exported because the ECOMM_PAYMENT release pays exactly what the invoice
 * bills — the release creator calls this rather than re-deriving the same
 * lines from the same orders (rule 34).
 */
export async function computeSellerPayoutsForPod(pod: any, fs: any): Promise<Map<string, SellerBucket>> {
  const requests = pod.product_requests ?? [];
  if (!requests.length) return new Map();

  const soldByProduct = await collectSoldByProduct(pod._id);

  const productIds = requests.map((r: any) => r.product_id);
  const products = await InventoryProductModel.find({ _id: { $in: productIds } })
    .select('commission_pct brand_id listing_submitted_by_id listing_submitted_by_name')
    .lean();
  const byId = new Map(products.map((p: any) => [String(p._id), p]));

  // Brand-level commission overrides (Onboarded E-Commerce Brands): when set
  // (> 0) the brand's %% wins over the per-product pct and the global default.
  const brandIds = [...new Set(products.map((p: any) => String(p.brand_id ?? '')).filter(Boolean))];
  const brands = brandIds.length
    ? await EcommBrandModel.find({ _id: { $in: brandIds } }).select('product_commission_pct product_commission_zero').lean()
    : [];
  const brandPctById = new Map(brands.map((b: any) => [String(b._id), commissionOverride(b.product_commission_pct, b.product_commission_zero)]));

  return buildSellerBuckets(requests, byId, brandPctById, soldByProduct, fs);
}

/**
 * One seller's product invoice (gross − Duncit commission = net payout) and the
 * "payment sent" message, raised once their payout has really been paid.
 */
export async function sendSellerPayoutInvoice(pod: any, fs: any, payment: SellerPayment) {
  const bucket = (await computeSellerPayoutsForPod(pod, fs)).get(payment.sellerId);
  if (bucket) await sendSellerInvoice(payment, bucket, pod, fs);
}
