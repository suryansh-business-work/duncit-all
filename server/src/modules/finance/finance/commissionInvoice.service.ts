import { GraphQLError } from 'graphql';
import { Types, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { generateCommissionInvoicePdf } from '@services/payout/commission-invoice.pdf';
import { gstState } from '@services/pdf/gst';
import { toPaise } from '@utils/money';
import type { ICommissionInvoiceParty } from './commissionInvoice.model';
import { getFinanceSettings, nextInvoiceNumber, type IFinanceSettings } from './finance.model';
import { isGstRegistered, isValidGstin, normalizeGstin } from './gstRegistration';
import { gstSetupOf } from './gstRates';
import { PaymentReleaseModel, type IPaymentRelease } from './paymentRelease.model';
import { sellerPayoutHeld } from './sellerPayoutHold.error';
import { gstInsidePaise, pctOfPaise } from './taxDeduction.math';

/**
 * Duncit's commission tax invoice on a seller payout, and the one place its
 * money is worked out. Issued once, inside the approval's transaction, from the
 * commission recorded on the release. Finance chooses whether the GST is inside
 * that commission (the payout is unchanged) or charged on top of it (the GST is
 * taken from the payout too, see `releasePayout`).
 *
 * Nothing is issued or taken until Finance has switched the platform commission
 * rate on, entered its SAC, and Duncit is GST-registered with a GSTIN.
 */

interface SellerBrand {
  brand_name?: string;
  registered_business_name?: string;
  gstin?: string;
  address_line1?: string;
  city?: string;
  state?: string;
  postal_code?: string;
}

/** What the money of a commission invoice is worked out from. */
export type CommissionSource = Pick<
  IPaymentRelease,
  'pod_id' | 'host_user_id' | 'beneficiary_name' | 'amount_requested' | 'sale_gross_amount' | 'sale_commission_amount'
>;

/** The commission recorded on the release; on one raised before it was recorded, its sale less what it asked to pay. */
function commissionPaise(release: CommissionSource): number {
  if (typeof release.sale_commission_amount === 'number') return toPaise(release.sale_commission_amount);
  if (typeof release.sale_gross_amount !== 'number') return 0;
  return toPaise(release.sale_gross_amount) - toPaise(release.amount_requested);
}

/** The brands whose goods this seller sold on the pod; a product with no brand falls back to the seller's own. */
async function sellerBrands(release: CommissionSource, sellerId: string): Promise<SellerBrand[]> {
  const orders = await ProductOrderModel.find({ pod_id: release.pod_id }).select('line_items').lean();
  const sold = orders.flatMap((order) => order.line_items).map((line) => line.product_id);
  const products = await InventoryProductModel.find({ _id: { $in: sold }, listing_submitted_by_id: sellerId })
    .select('brand_id')
    .lean();
  const brandIds = products.map((p) => p.brand_id).filter(Boolean);
  return EcommBrandModel.find(
    brandIds.length ? { _id: { $in: brandIds } } : { owner_user_id: new Types.ObjectId(sellerId) }
  )
    .select('brand_name registered_business_name gstin address_line1 city state postal_code')
    .sort({ created_at: 1 })
    .lean<SellerBrand[]>();
}

/** Who the invoice is billed to and where they are; null when the seller's brands hold different GSTINs. */
async function recipientOf(
  release: CommissionSource
): Promise<{ party: ICommissionInvoiceParty; state: string } | null> {
  const brands = await sellerBrands(release, String(release.host_user_id));
  const registered = brands.filter((b) => isValidGstin(normalizeGstin(b.gstin)));
  if (new Set(registered.map((b) => normalizeGstin(b.gstin))).size > 1) return null;
  const brand: SellerBrand = registered[0] ?? brands[0] ?? {};
  const gstin = registered.length ? normalizeGstin(brand.gstin) : '';
  return {
    party: {
      name: brand.registered_business_name || brand.brand_name || release.beneficiary_name,
      address: [brand.address_line1, brand.city, brand.state, brand.postal_code].filter(Boolean).join(', '),
      gstin,
    },
    // The GSTIN's state code decides; an unregistered seller's address does.
    state: gstin ? gstin.slice(0, 2) : (gstState(brand.state)?.code ?? ''),
  };
}

const supplierOf = (fs: IFinanceSettings): ICommissionInvoiceParty => ({
  name: fs.business_legal_name || fs.business_name,
  address: fs.business_address,
  gstin: normalizeGstin(fs.business_gstin),
});

/** Whether GST is charged on Duncit's commission under these settings, how, and at what rate. */
export function commissionGstTermsOf(fs: IFinanceSettings) {
  const setup = gstSetupOf(fs);
  const { enabled, rate } = setup.types.platform_commission;
  const registered = isGstRegistered(fs) && isValidGstin(normalizeGstin(fs.business_gstin));
  const charged = enabled && rate > 0 && !!setup.commission_sac && registered;
  return { charged, on_top: charged && setup.commission_gst_on_top === true, rate_pct: rate };
}

/** The invoice's parties and money for one payout, in paise; null when no invoice may be issued for it. */
export async function commissionChargeOf(release: CommissionSource, fs: IFinanceSettings) {
  const terms = commissionGstTermsOf(fs);
  const commission = commissionPaise(release);
  const recipient = terms.charged && commission > 0 ? await recipientOf(release) : null;
  if (!recipient) return null;
  const tax = terms.on_top ? pctOfPaise(commission, terms.rate_pct) : gstInsidePaise(commission, terms.rate_pct);
  return {
    recipient,
    rate: terms.rate_pct,
    tax,
    total: terms.on_top ? commission + tax : commission,
    /** What the payout gives up beyond the commission already taken off it. */
    onTop: terms.on_top ? tax : 0,
  };
}

/** Refuses an approval too small to hold the GST charged on top of the commission: a payout is never negative. */
export async function assertCommissionGstCovered(release: CommissionSource, approvedAmount: number): Promise<void> {
  const charge = await commissionChargeOf(release, await getFinanceSettings());
  if (!charge || charge.onTop <= toPaise(approvedAmount)) return;
  const due = (charge.onTop / 100).toFixed(2);
  throw sellerPayoutHeld(
    `the GST charged on top of Duncit's commission is ${due}, more than the amount approved. Approve at least ${due}, or reject the request.`
  );
}

/** Number and freeze the commission invoice of a just-approved seller payout, and answer the release as it now stands. */
export async function issueCommissionInvoice(
  release: IPaymentRelease,
  session: ClientSession | undefined
): Promise<IPaymentRelease> {
  if (release.kind !== 'ECOMM_PAYMENT' || release.commission_invoice) return release;
  const fs = await getFinanceSettings();
  const setup = gstSetupOf(fs);
  if (!setup.types.platform_commission.enabled) return release;

  const supplier = supplierOf(fs);
  const charge = await commissionChargeOf(release, fs);
  if (!charge) {
    logs.server.warn('commissionInvoice', 'issue', {
      release_id: release.release_id,
      has_commission: commissionPaise(release) > 0,
      has_rate: setup.types.platform_commission.rate > 0,
      has_sac: !!setup.commission_sac,
      registered: isGstRegistered(fs) && isValidGstin(supplier.gstin),
      msg: 'no commission tax invoice for this payout',
    });
    return release;
  }

  const invoice = {
    invoice_no: await nextInvoiceNumber(session),
    issued_at: new Date(),
    supplier,
    recipient: charge.recipient.party,
    sac: setup.commission_sac,
    gst_pct: charge.rate,
    place_of_supply: charge.recipient.state || supplier.gstin.slice(0, 2),
    total_amount: charge.total / 100,
    taxable_amount: (charge.total - charge.tax) / 100,
    gst_amount: charge.tax / 100,
    gst_on_top_amount: charge.onTop / 100,
  };
  const saved = await PaymentReleaseModel.findByIdAndUpdate(
    release._id,
    { $set: { commission_invoice: invoice } },
    { new: true, runValidators: true, session }
  ).orFail();
  logs.server.info('commissionInvoice', 'issue', {
    release_id: release.release_id,
    invoice_no: invoice.invoice_no,
    total_amount: invoice.total_amount,
    gst_amount: invoice.gst_amount,
    gst_on_top_amount: invoice.gst_on_top_amount,
  });
  return saved;
}

const notFound = () =>
  new GraphQLError('There is no commission invoice for this payout', { extensions: { code: 'NOT_FOUND' } });

/** The invoice PDF, for Finance or for the seller it is billed to; anyone else reads it as not found. */
export async function commissionInvoiceFile(releaseDocId: string, viewer: { id: string; isFinance: boolean }) {
  if (!Types.ObjectId.isValid(releaseDocId)) throw notFound();
  const release = await PaymentReleaseModel.findById(releaseDocId);
  const invoice = release?.commission_invoice;
  if (!release || !invoice || !(viewer.isFinance || String(release.host_user_id) === viewer.id)) throw notFound();
  const fs = await getFinanceSettings();
  const content = await generateCommissionInvoicePdf({
    invoice,
    pod_title: release.pod_title,
    release_id: release.release_id,
    currency_symbol: fs.currency_symbol,
    invoice_logo_url: fs.invoice_logo_url,
    invoice_support_email: fs.invoice_support_email,
    invoice_support_phone: fs.invoice_support_phone,
  });
  logs.server.info('commissionInvoice', 'download', { release_id: release.release_id, actor_id: viewer.id });
  return {
    filename: `commission-invoice-${invoice.invoice_no.replaceAll(/[^A-Za-z0-9_-]+/g, '-')}.pdf`,
    mime: 'application/pdf',
    content_base64: content.toString('base64'),
  };
}
