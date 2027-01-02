import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import crypto from 'node:crypto';
import { PaymentModel, type IPayment } from './payment.model';
import { assertBookableRow, PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { UserModel } from '@modules/access/user/user.model';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { loadNotifyRecipients, recipientName } from '@services/notify/notify.recipients';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { effectiveGstPct } from '@modules/finance/finance/gstRegistration';
import { cartGstPct } from '@modules/finance/finance/gstRates';
import { podGstPct } from '@modules/finance/finance/gstSetup';
import { assertPodShopOrderingOpen } from '@modules/finance/finance/podShopOrdering';
import { bookingTermsService, type BookingTerms } from '@modules/finance/bookingTerms/bookingTerms.service';
import { invoiceDataForPayment } from './payment.invoice';
import { generateInvoicePdf } from '@services/invoice/invoice.pdf';
import { paymentFinalizer } from './payment.finalize';
import { roundOffOf, roundUpBill } from './payment.roundoff';
import { RAZORPAY_ID_SEARCH_FIELDS, razorpayIdsOf } from './payment.gatewayIds';
import { PAYMENT_SHOP_FILTER, type PaymentShop } from './payment.source';
import { paymentSearchAlso } from './payment.podSearch';
import { processGatewayRefund, publicRefundStatus, queueGatewayRefund, rentalRefundsOf } from './payment.gatewayRefund';
import { withTransaction } from '@utils/mongoTransaction';
import { recordPaymentEvent } from '@modules/finance/failedPayment/paymentEvent.service';
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  getRazorpayKeys,
  isRazorpayConfigured,
  verifyRazorpaySignature,
} from './razorpay.gateway';
import { couponService } from '@modules/finance/coupon/coupon.service';
import { coinService } from '@modules/finance/coin/coin.service';
import {
  giftcardService,
  type GiftCardPurchaseFacts,
} from '@modules/finance/giftcard/giftcard.service';
import { factsQuantity, factsTotal } from '@modules/finance/giftcard/giftcard.facts';
import { giftCardOrderService } from '@modules/finance/giftcardOrder/giftCardOrder.service';
import { toPostalAddress, composeAddressLine, type PostalAddress } from '@utils/address';
import { maxSeatsForBooking, normalizeSeats } from '@modules/pods/pod/pod.seats';
import { smartIncentiveFor } from '@modules/engagement/smartIncentive/smartIncentive.rules';
import { smartIncentiveService } from '@modules/engagement/smartIncentive/smartIncentive.service';
import { assertTotalAsShown, CART_REFRESH } from './payment.expectedTotal';
import { recordPaymentReversal } from './payment.reversal';
import { combineFilters, runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { PodScope } from '../financeScope';
import { logs } from '@observability/log';
import { sendEmail } from '@services/email/email.service';
import { getUrlConfigs } from '@config/url-configs';
import { assertPodOpenForBooking } from '@utils/hidden';
import type { ProductCheckoutGstDTO } from './payment.validator';
import { podBookingClosed } from '@modules/pods/pod/pod.lifecycle';
import { EMPTY_RENTALS, resolveRentalLines, type RentalResolution } from '@modules/venues/venueRental/rentalCheckout';
import { paymentRentalLines } from '@modules/venues/venueRental/rentalLines';
import {
  isFeatureEnabled,
  PRODUCT_VISIBILITY_FLAG,
} from '@modules/platform/settings/featureFlag.gate';
import { roundAmount as round2 } from '@utils/money';

/**
 * The dummy gateway marks a payment paid without taking any money, so it may
 * only run where no real one can: Finance's test switch is on AND no Razorpay
 * key is set. The switch alone is not enough, because it is one mistaken click
 * and any signed-in client can call these mutations directly.
 */
async function assertDummyGatewayAllowed(dummyMode: boolean) {
  const refuse = (message: string): never => {
    throw new GraphQLError(message, { extensions: { code: 'BAD_REQUEST' } });
  };
  if (!dummyMode) refuse('Live payment gateway is not configured. Enable dummy mode to test.');
  if (await isRazorpayConfigured()) refuse('Online payment is live. Pay through Razorpay.');
}

const emptyBilling = () => ({
  name: '',
  email: '',
  phone: '',
  gstin: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
});

// Exported so a caller that ALREADY holds the document can shape it without a
// second read: the public `Payment` must come out of exactly one mapper.
export const toPub = (p: IPayment) => ({
  id: String(p._id),
  payment_id: p.payment_id,
  invoice_no: p.invoice_no,
  // Empty for a pet-store guest checkout, which has no account behind it.
  user_id: p.user_id ? String(p.user_id) : '',
  user_name: p.user_name,
  user_email: p.user_email,
  user_phone: p.user_phone,
  billing_address: p.billing_address ?? '',
  billing: { ...emptyBilling(), ...((p.billing as any)?.toObject?.() ?? p.billing) },
  checkout_url: p.checkout_url ?? '',
  target_type: p.target_type,
  pod_id: p.pod_id ? String(p.pod_id) : null,
  description: p.description,
  subtotal: p.subtotal,
  platform_fee_pct: p.platform_fee_pct,
  platform_fee_amount: p.platform_fee_amount,
  gst_pct: p.gst_pct,
  gst_amount: p.gst_amount,
  total: p.total,
  // Payments taken before bills were rounded up carry no round-off.
  round_off: roundOffOf(p),
  currency_symbol: p.currency_symbol,
  coupon_code: p.coupon_code ?? null,
  coupon_discount: p.coupon_discount ?? 0,
  coins_redeemed: p.coins_redeemed ?? 0,
  // Payments priced before the Smart Incentive existed carry neither.
  smart_incentive_amount: p.smart_incentive_amount ?? 0,
  smart_incentive_pct: p.smart_incentive_pct ?? 0,
  status: p.status,
  gateway: p.gateway,
  gateway_ref: p.gateway_ref,
  // The ids Razorpay's dashboard shows — never our own payment_id reference.
  ...razorpayIdsOf(p),
  paid_at: p.paid_at ? p.paid_at.toISOString() : null,
  // How far the post-payment pipeline got, and whether it left money owing.
  // Payments captured before the pipeline existed have no stored state.
  finalize_state: p.finalize_state ?? 'NOT_STARTED',
  needs_refund: p.needs_refund === true,
  // Where its latest refund stands at Razorpay — accepted is not yet in the bank.
  refund_status: publicRefundStatus(p.metadata),
  coins_earned: p.coins_earned ?? 0,
  // Frozen at checkout, so a later rate change cannot rewrite what was rented.
  rental_lines: paymentRentalLines(p.metadata),
  created_at: p.created_at.toISOString(),
  updated_at: p.updated_at.toISOString(),
});

/** Allowlists for the shared table engine (paymentsTable — DUNCIT TABLE CONTRACT v1). */
const PAYMENT_TABLE_CONFIG: TableEntityConfig = {
  // A Razorpay payment / order / refund id pasted from the dashboard finds its row too.
  searchFields: ['payment_id', 'invoice_no', 'user_name', 'user_email', ...RAZORPAY_ID_SEARCH_FIELDS],
  sortFields: {
    payment_id: 'payment_id',
    invoice_no: 'invoice_no',
    user_name: 'user_name',
    user_email: 'user_email',
    description: 'description',
    subtotal: 'subtotal',
    platform_fee_amount: 'platform_fee_amount',
    gst_amount: 'gst_amount',
    coins_redeemed: 'coins_redeemed',
    coins_earned: 'coins_earned',
    total: 'total',
    round_off: 'round_off',
    smart_incentive_amount: 'smart_incentive_amount',
    status: 'status',
    gateway: 'gateway',
    coupon_code: 'coupon_code',
    paid_at: 'paid_at',
    created_at: 'created_at',
  },
  filterFields: {
    status: { type: 'enum' },
    target_type: { type: 'enum' },
    gateway: { type: 'string' },
    user_id: { type: 'string' },
    pod_id: { type: 'string' },
    coupon_code: { type: 'string' },
    payment_id: { type: 'string' },
    user_name: { type: 'string' },
    description: { type: 'string' },
    subtotal: { type: 'number' },
    platform_fee_amount: { type: 'number' },
    gst_amount: { type: 'number' },
    coins_redeemed: { type: 'number' },
    coins_earned: { type: 'number' },
    total: { type: 'number' },
    round_off: { type: 'number' },
    smart_incentive_amount: { type: 'number' },
    paid_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export interface QuoteBreakup {
  subtotal: number;
  platform_fee_pct: number;
  platform_fee_amount: number;
  gst_pct: number;
  gst_amount: number;
  total: number;
  /** What rounding the bill up to a whole rupee added — inside `total`, outside
   * `subtotal` and `gst_amount`. 0 until `applyCoins` settles the bill. */
  round_off: number;
  currency_symbol: string;
  dummy_mode: boolean;
}

export async function computeQuote(
  amount: number,
  opts?: { inclusive?: boolean; untaxed?: number; gstPct?: number }
): Promise<QuoteBreakup> {
  const fs = await getFinanceSettings();
  const f = fs.platform_fee_pct / 100;
  const inclusive = opts?.inclusive !== false; // default: pod_amount is the gross GST-inclusive total
  const value = Math.max(0, Number(amount) || 0);
  // Money inside the bill but outside the GST — a venue's rental deposits when
  // the Venues console does not tax them. It stays in subtotal (subtotal + gst
  // still equals the bill) but carries no tax and no platform fee.
  const untaxed = Math.min(value, Math.max(0, Number(opts?.untaxed) || 0));
  const taxable = value - untaxed;
  // Mirror the settlement engine (breakdown.math.ts): GST is extracted inclusive
  // from the total (P × g/(100+g)); the taxable value is the net-of-GST amount.
  // 0 while Duncit is not GST-registered: an unregistered business charges no GST.
  // A checkout whose payment type has its own rate (finance/gstRates) passes it.
  const gstPct = opts?.gstPct ?? effectiveGstPct(fs);
  const gst_amount = inclusive
    ? round2((taxable * gstPct) / (100 + gstPct))
    : round2(taxable * (gstPct / 100));
  const subtotal = inclusive ? round2(value - gst_amount) : round2(value);
  const total = inclusive ? round2(value) : round2(subtotal + gst_amount);
  // Platform fee is Duncit's revenue taken FROM the net (fee = net × f) — a memo
  // line that already sits inside `subtotal`, never added on top of the total.
  // Defined on the same base as the engine so invoices reconcile with settlement.
  const platform_fee_amount = round2(Math.max(0, subtotal - untaxed) * f);
  return {
    subtotal,
    platform_fee_pct: fs.platform_fee_pct,
    platform_fee_amount,
    gst_pct: gstPct,
    gst_amount,
    total,
    round_off: 0,
    currency_symbol: fs.currency_symbol,
    dummy_mode: fs.dummy_mode,
  };
}

/**
 * Duncit's own payment reference. It used to be `pay_…`, the exact shape of a
 * Razorpay payment id, so Finance read it as one and it never matched the
 * dashboard; new rows carry an unmistakable DPAY- reference instead. Older rows
 * keep theirs — nothing parses the prefix, and invoices, tickets and messages
 * already quote them.
 */
export const newPaymentId = () =>
  `DPAY-${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

/** One resolved, invoice-ready checkout line per product+variant selection. */
interface ResolvedProductLine {
  product_id: string;
  /** The pod this line was bought from — a unified cart spans pods, and the
   * per-pod stock gate + product-order split both need it. */
  pod_id: string;
  variant_id: string;
  variant_label: string;
  variant_sku: string;
  name: string;
  quantity: number;
  unit_cost: number;
  gross: number;
  fulfilment_method?: string;
  /** The product's HSN code, which picks its category's GST rate. */
  hsn_code?: string;
}

interface ProductResolution {
  lines: ResolvedProductLine[];
  total: number;
  /** True when any selected product delivers via ShipRocket (address needed). */
  needs_shipping: boolean;
}

const EMPTY_PRODUCT_RESOLUTION: ProductResolution = { lines: [], total: 0, needs_shipping: false };

/**
 * Resolve the buyer's product selections against the pod's product_requests
 * snapshot and — when a variant was chosen — the live product's variant subdoc,
 * whose price and stock win. Gates every line: variant stock, and the pod's
 * remaining (stocked − already sold) units per product. Throws on anything not
 * buyable; returns invoice-ready lines plus the priced total.
 */
/** One merged product+variant selection line (duplicate rows summed). */
interface MergedSelection {
  product_id: string;
  variant_id: string;
  quantity: number;
  fulfilment_method?: string;
}

/** Merge duplicate selections of the same product+variant into one line. */
function mergeProductSelections(selectedProducts: any[]): Map<string, MergedSelection> {
  const merged = new Map<string, MergedSelection>();
  for (const sel of selectedProducts) {
    const productId = String(sel?.product_id || '');
    const quantity = Number(sel?.quantity) || 0;
    if (!productId || quantity <= 0) continue;
    const variantId = sel?.variant_id ? String(sel.variant_id) : '';
    const key = `${productId}|${variantId}`;
    const row = merged.get(key) ?? {
      product_id: productId,
      variant_id: variantId,
      quantity: 0,
      fulfilment_method: sel?.fulfilment_method ? String(sel.fulfilment_method) : undefined,
    };
    row.quantity += quantity;
    merged.set(key, row);
  }
  return merged;
}

/** Build one invoice-ready line for a merged selection, applying variant price +
 * stock gates. Throws when the chosen variant is gone or out of stock. */
function buildResolvedLine(row: MergedSelection, snapshot: any, product: any, podId: string): ResolvedProductLine {
  let unitCost = Number(snapshot.unit_cost || 0);
  let variant: any = null;
  if (row.variant_id) {
    variant = (product?.variants ?? []).find((v: any) => String(v._id) === row.variant_id) ?? null;
    if (!variant) {
      throw new GraphQLError('The selected product variant is no longer available', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    unitCost = Number(variant.unit_cost || 0);
    if (row.quantity > Number(variant.inventory_count || 0)) {
      throw new GraphQLError(
        `Only ${variant.inventory_count} ${snapshot.product_name} (${variant.option_label}) in stock`,
        { extensions: { code: 'BAD_USER_INPUT' } }
      );
    }
  }
  return {
    product_id: row.product_id,
    pod_id: podId,
    variant_id: row.variant_id,
    variant_label: variant?.option_label ?? '',
    variant_sku: variant?.sku ?? '',
    name: snapshot.product_name || 'Product',
    quantity: row.quantity,
    unit_cost: unitCost,
    gross: round2(unitCost * row.quantity),
    fulfilment_method: row.fulfilment_method,
    ...(product?.hsn_code ? { hsn_code: String(product.hsn_code) } : {}),
  };
}

/** Pod-level gate: the pod's remaining stocked units, net of earlier sales. */
function assertPodRemainingStock(perProductQty: Map<string, number>, allowed: Map<string, any>) {
  for (const [productId, quantity] of perProductQty) {
    const snapshot = allowed.get(productId);
    const remaining = Math.max(0, Number(snapshot.quantity || 0) - Number(snapshot.sold_count || 0));
    if (quantity > remaining) {
      throw new GraphQLError(`Only ${remaining} ${snapshot.product_name} available`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
  }
}

/** Pay-time gate for the temporary-deactivate flags: a paused product — or one
 * whose brand is deactivated — is hidden from the shop, so a checkout still
 * carrying it (stale cart / open pod page) must fail here instead of selling a
 * hidden product. Already-placed orders are never re-checked. */
async function assertProductsActive(products: any[]) {
  const pausedProduct = products.find((p: any) => p.is_active === false);
  if (pausedProduct) {
    throw new GraphQLError(`${pausedProduct.product_name || 'A selected product'} is currently unavailable`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  const brandIds = [...new Set(products.map((p: any) => (p.brand_id ? String(p.brand_id) : '')).filter(Boolean))];
  if (brandIds.length === 0) return;
  // Not live = paused, un-approved or integrations pending: none of them sells.
  const pausedBrands = await EcommBrandModel.find({ _id: { $in: brandIds }, live: { $ne: true } })
    .select('_id')
    .lean();
  if (pausedBrands.length === 0) return;
  const paused = new Set(pausedBrands.map((b: any) => String(b._id)));
  const hit = products.find((p: any) => p.brand_id && paused.has(String(p.brand_id)));
  throw new GraphQLError(`${hit?.product_name || 'A selected product'} is currently unavailable`, {
    extensions: { code: 'BAD_USER_INPUT' },
  });
}

async function resolveProductLines(pod: any, selectedProducts: any[] = []): Promise<ProductResolution> {
  const allowed = new Map<string, any>(
    (pod?.product_requests ?? []).map((item: any) => [String(item.product_id), item])
  );
  const merged = mergeProductSelections(selectedProducts);
  if (merged.size === 0) return EMPTY_PRODUCT_RESOLUTION;
  // Both pod-checkout paths land here, so this is the one place a ticket can
  // pick up add-on products — and the one place the product kill switch has to
  // be honoured for a booking that carries a shop line.
  if (!(await isFeatureEnabled(PRODUCT_VISIBILITY_FLAG))) {
    throw new GraphQLError('Products are currently unavailable', {
      extensions: { code: 'FEATURE_DISABLED', flag: PRODUCT_VISIBILITY_FLAG },
    });
  }

  const productIds = Array.from(new Set(Array.from(merged.values(), (r) => r.product_id))).filter(
    (id) => Types.ObjectId.isValid(id)
  );
  const products = await InventoryProductModel.find({ _id: { $in: productIds } })
    .select('product_name variants delivery_target is_active brand_id hsn_code')
    .lean();
  await assertProductsActive(products);
  await assertPodShopOrderingOpen(products);
  const productMap = new Map<string, any>(products.map((p: any) => [String(p._id), p]));

  const lines: ResolvedProductLine[] = [];
  const perProductQty = new Map<string, number>();
  let needsShipping = false;
  for (const row of merged.values()) {
    const snapshot = allowed.get(row.product_id);
    if (!snapshot) {
      throw new GraphQLError('Selected product is not available for this pod', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const product = productMap.get(row.product_id);
    if (product?.delivery_target === 'SHIPROCKET') needsShipping = true;
    perProductQty.set(row.product_id, (perProductQty.get(row.product_id) ?? 0) + row.quantity);
    lines.push(buildResolvedLine(row, snapshot, product, String(pod?._id ?? '')));
  }
  assertPodRemainingStock(perProductQty, allowed);
  return { lines, total: round2(lines.reduce((s, l) => s + l.gross, 0)), needs_shipping: needsShipping };
}

const userDisplayName = (user: any) =>
  [user.profile?.first_name ?? user.first_name, user.profile?.last_name ?? user.last_name]
    .filter(Boolean)
    .join(' ')
    .trim() ||
  user.auth?.email ||
  user.email ||
  'Customer';

/**
 * Resolve the buyer identity + structured billing snapshot for a checkout.
 * Prefers the structured `input.billing` (address may differ from the main
 * address); falls back to the legacy free-text `billing_address` (parsed into
 * line1) so older clients keep working. Composes the flat `billing_address`
 * string from the structured parts for legacy readers + compact displays.
 */
export function buildBuyerFields(input: any, user: any) {
  // The phone is optional at checkout: without a number there is no phone at
  // all, so the dialling code alone is never recorded.
  const phoneNumber = String(input.contact_phone_number ?? '').trim();
  const phoneExtension = String(input.contact_phone_extension ?? '').trim();
  const contactPhone = phoneNumber ? `${phoneExtension} ${phoneNumber}`.trim() : '';
  const name = String(input.contact_name ?? '').trim() || userDisplayName(user);
  const email = String(input.contact_email ?? '').trim().toLowerCase();
  const legacyText = String(input.billing_address ?? '').trim();
  // Structured billing is preferred; legacy free-text goes into line1 verbatim,
  // and its one-line string is kept exactly as typed (no country appended).
  const address: PostalAddress = input.billing
    ? toPostalAddress(input.billing)
    : toPostalAddress({ line1: legacyText });
  const gstin = String(input.billing?.gstin ?? '').trim().toUpperCase();
  // Billing email may be entered separately; defaults to the main contact email.
  const billingEmail = String(input.billing?.email ?? '').trim().toLowerCase() || email;
  const billing = { name, email: billingEmail, phone: contactPhone, gstin, ...address };
  const billing_address = input.billing ? composeAddressLine(address) : legacyText;
  return { user_name: name, user_email: email, user_phone: contactPhone, billing, billing_address };
}

/** A member's unlocked Smart Incentive as priced for one booking. */
type SmartIncentive = ReturnType<typeof smartIncentiveFor>;

const NO_SMART_INCENTIVE: SmartIncentive = { pct: 0, amount: 0 };

/** The discount fields a checkout quote reports beside its tax lines. */
const quoteDiscounts = (smartIncentive: SmartIncentive) => ({
  smart_incentive_amount: smartIncentive.amount,
  smart_incentive_pct: smartIncentive.pct,
});

/** Every seat of a booking at the pod's list price. */
const ticketGrossOf = (pod: { pod_amount?: number | null }, seats: number) =>
  round2(Number(pod.pod_amount || 0) * seats);

/**
 * A pod booking's payable: the ticket money less the member's unlocked Smart
 * Incentive (`incentivePct`, 0 when none), plus add-on products charged once at
 * full price. The incentive never touches the products, so
 * `product_cost_total` stays the product gross that settlement and refunds
 * subtract.
 */
function pricePodBooking(pod: any, seats: number, addOns: number, incentivePct = 0) {
  const gross = ticketGrossOf(pod, seats);
  const smartIncentive = smartIncentiveFor(gross, incentivePct);
  return {
    smartIncentive,
    payableAmount: round2(gross - smartIncentive.amount + addOns),
  };
}

/** The metadata blob recorded on every payment doc (source + pod breakdown).
 * `products` is the checkout's resolved product selection (variant-aware). */
export const paymentMetadata = (
  input: any,
  pod: any,
  products: ProductResolution,
  rentals: RentalResolution = EMPTY_RENTALS
) => {
  const seats = pod ? clampSeatsForPod(pod, input.seats) : null;
  return {
    source: 'app_checkout',
    checkout_url: input.checkout_url,
    pod_id: input.pod_id || null,
    ticket_amount: pod ? Number(pod.pod_amount || 0) : null,
    // Read back at capture time — a webhook replay must book the seats that were
    // actually paid for, never the client's word at that later moment.
    seats,
    // Every ticket at list price.
    ticket_gross: pod && seats ? ticketGrossOf(pod, seats) : null,
    product_cost_total: pod ? products.total : null,
    selected_products: input.selected_products ?? [],
    // Invoice-ready product lines (name/qty/unit/gross + chosen variant).
    product_lines: products.lines,
    // Fulfilment intent for the product order created on payment success.
    fulfilment_method: input.fulfilment_method ?? 'PICKUP',
    shipping_address: input.shipping_address ?? null,
    // Rented items: priced lines plus their money, kept apart from the ticket the
    // way products are (addOnMoneyOf). The venue is frozen beside them so the
    // capture books the venue that was paid for.
    rental_lines: rentals.lines,
    rental_rent_total: rentals.rent_total,
    rental_deposit_total: rentals.deposit_total,
    rental_total: rentals.total,
    rental_venue_id: rentals.lines.length > 0 && pod?.venue_id ? String(pod.venue_id) : null,
    // Frozen: whether these deposits were taxed, as the venue was set at checkout.
    rental_deposit_gst: rentals.deposit_gst,
  };
};

/** Apply an optional coupon to the payable, returning the priced quote, the
 * undiscounted original total (for strikethrough/records) and the coupon meta.
 * The payable already has the Smart Incentive off (`discountsOff`), so the
 * coupon (its floor and min_order_amount) is evaluated on the discounted bill;
 * the original total adds it back — the gross before EVERY discount.
 * Throws when a supplied coupon is invalid — never silently ignores it. */
async function applyCoupon(
  input: any,
  payableAmount: number,
  userId: string,
  discountsOff: number,
  uncouponed = 0,
  untaxed: number,
  gstPct?: number
) {
  const originalQuote = await computeQuote(payableAmount, { untaxed, gstPct });
  const originalTotal = round2(originalQuote.total + discountsOff);
  const code = (input.coupon_code || '').trim();
  if (!code) {
    return {
      quote: originalQuote,
      originalTotal,
      couponCode: null as string | null,
      couponDiscount: 0,
    };
  }
  // Rented items are charged in full: the coupon (its floor and minimum order
  // too) is weighed on the rest of the bill, and the rentals are added back.
  const couponable = round2(payableAmount - uncouponed);
  const result = await couponService.evaluate(code, input.pod_id ?? null, couponable, userId);
  if (!result.ok)
    throw new GraphQLError(result.message ?? 'Invalid coupon', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  const quote = await computeQuote(round2(result.final_total + uncouponed), { untaxed, gstPct });
  return {
    quote,
    originalTotal,
    couponCode: result.coupon!.code,
    couponDiscount: round2(originalQuote.total - quote.total),
  };
}

/**
 * The whole coins a buyer may spend on a bill of `billRupees`. The requested
 * count is the client's ASK, never the authority: it is clamped to the live
 * balance and to the (already rounded) bill, so a tampered request can neither
 * overdraw the balance nor redeem more than is owed. A guest has no balance.
 */
async function redeemableCoins(
  requested: unknown,
  userId: string | null | undefined,
  billRupees: number
): Promise<number> {
  const wanted = Math.floor(Number(requested) || 0);
  if (wanted <= 0 || !userId) return 0;
  const balance = await coinService.balanceOf(userId);
  return Math.max(0, Math.min(wanted, Math.floor(balance), billRupees));
}

/**
 * Settle an already-couponed quote: round the bill UP to a whole rupee, then
 * spend the buyer's Duncit Coins against the rounded bill. EVERY checkout ends
 * here — with or without coins — so there is one place a payable total is made.
 *
 * The order matters. Rounding comes after the coupon (a coupon can then never
 * leave paise, or a negative amount, to charge) and before the coins (whole
 * coins can then always clear the whole bill: the old code floored the coins to
 * a ₹101.47 bill, handed one back to stay over the gateway's ₹1 minimum, and
 * charged ₹1.47 on an order "fully paid" in coins).
 *
 * Coins still work exactly like the coupon discount — they cut the gross and
 * the tax lines are re-priced on what is left, so GST is charged on what was
 * really paid. The round-off is NOT part of that value: it is added to the
 * total after the tax lines are final and is never re-priced. See
 * payment.roundoff.ts for the identity the stored fields keep.
 *
 * The coins are not debited here — that happens on payment success, the same
 * way a coupon's redemption is only recorded once the money actually lands.
 */
export async function applyCoins(
  requested: unknown,
  userId: string | null | undefined,
  quote: QuoteBreakup,
  uncoined = 0,
  untaxed = 0
): Promise<{ quote: QuoteBreakup; coinsRedeemed: number }> {
  const bill = roundUpBill(quote.total);
  // Coins never pay for `uncoined` money (rented items): they are capped at the
  // rest of the rounded bill. Rental money is whole rupees, so the cap is too.
  const coinsRedeemed = await redeemableCoins(requested, userId, Math.max(0, Math.floor(bill.rounded - uncoined)));
  // Coins that also cover the round-off take the taxable value to zero, never below.
  const priced =
    coinsRedeemed > 0
      ? await computeQuote(Math.max(0, round2(quote.total - coinsRedeemed)), { untaxed, gstPct: quote.gst_pct })
      : quote;
  return {
    quote: { ...priced, total: bill.rounded - coinsRedeemed, round_off: bill.round_off },
    coinsRedeemed,
  };
}

export const SHOP_COINS_MESSAGE = "Duncit Coins can't be used on shop orders. Turn coins off and try again.";

/**
 * A pod shop order takes no Duncit Coins. An older app that still sends some is
 * told why, rather than charged more than the total it showed.
 */
async function priceShopOrder(requestedCoins: unknown, userId: string, couponedQuote: QuoteBreakup): Promise<QuoteBreakup> {
  if (Number(requestedCoins) >= 1) {
    throw new GraphQLError(SHOP_COINS_MESSAGE, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  // The checkout's one settlement rule, with no coins: the bill rounds up to a whole rupee.
  return (await applyCoins(0, userId, couponedQuote)).quote;
}

/** How a zero-charge order was settled. It skips the gateway either way, but the
 * invoice still has to name what actually paid for it. */
export const freeSettlement = (couponCode: string | null) =>
  couponCode
    ? { gateway: 'COUPON', label: 'Coupon (100% off)' }
    : { gateway: 'COINS', label: 'Duncit Coins' };

/**
 * Seats this checkout may buy. The client picks a number, but the price and the
 * capacity are the server's to decide — a client asking for 50 seats on a pod
 * with 3 left must not be quoted (or charged) for 50.
 */
function clampSeatsForPod(pod: any, requested: unknown): number {
  const seats = normalizeSeats(requested);
  const room = maxSeatsForBooking(pod);
  if (room <= 0) {
    throw new GraphQLError('Pod is full', { extensions: { code: 'POD_FULL' } });
  }
  if (seats > room) {
    throw new GraphQLError(`Only ${room} seat${room === 1 ? '' : 's'} left on this pod`, {
      extensions: { code: 'POD_FULL' },
    });
  }
  return seats;
}

/**
 * A booking is one membership. Topping up seats on an existing one is not a
 * supported flow and never was: the capture path records seats on a NEW
 * membership row, so a second purchase bumped the pod's `extra_seats` while the
 * membership kept its old count. A later backout then released only the old
 * count and orphaned the rest of the counter permanently — the pod quietly lost
 * capacity that nothing could give back. Both apps already hide the CTA for a
 * member, so this only closes the door the API left open.
 */
async function assertNotAlreadyBooked(podId: unknown, userId: string) {
  const { PodMemberModel } = await import('@modules/pods/podMember/podMember.model');
  const existing = await PodMemberModel.findOne({
    pod_id: podId,
    user_id: new Types.ObjectId(userId),
    status: { $in: ['JOINED', 'BACKOUT_IN_PROCESS'] },
  }).select('_id status');
  if (!existing) return;
  const message =
    existing.status === 'BACKOUT_IN_PROCESS'
      ? 'Your backout for this pod is still in process — use "Keep My Spot" to restore your booking.'
      : 'You have already booked this pod.';
  throw new GraphQLError(message, { extensions: { code: 'ALREADY_BOOKED' } });
}

/** A ship-to a courier can book: an object alone (even `{}`) is not one. */
const hasShipTo = (address?: { line1?: string | null; pincode?: string | null } | null) =>
  !!(address?.line1?.trim() && address?.pincode?.trim());

/** Resolve what the user actually pays (pod ticket + selected products, or a raw
 * amount) plus the human description. Shared by the dummy + Razorpay flows. */
export async function resolvePayable(input: any, userId?: string) {
  let pod: any = null;
  let payableAmount = Number(input.amount) || 0;
  let description = input.description || 'Booking';
  let products: ProductResolution = EMPTY_PRODUCT_RESOLUTION;
  let seats = 1;
  let smartIncentive = NO_SMART_INCENTIVE;
  let rentals = EMPTY_RENTALS;
  if (input.pod_id) {
    pod = await PodModel.findById(input.pod_id);
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
    assertBookableRow(pod);
    assertPodOpenForBooking(pod);
    // Open until the pod ENDS: a running pod can still be booked.
    if (podBookingClosed(pod)) {
      throw new GraphQLError('This pod has already taken place — booking is closed.', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    if (userId) await assertNotAlreadyBooked(pod._id, userId);
    seats = clampSeatsForPod(pod, input.seats);
    description =
      seats > 1
        ? `Pod booking · ${pod.pod_title} · ${seats} seats`
        : `Pod booking · ${pod.pod_title}`;
    products = await resolveProductLines(pod, input.selected_products ?? []);
    // A ShipRocket-delivered product cannot be ordered without somewhere to
    // ship it — reject up-front instead of creating a doomed SHIP order.
    if (products.needs_shipping && !hasShipTo(input.shipping_address)) {
      throw new GraphQLError('A delivery address is required for shipped products', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    // The ticket price is per seat, less the member's unlocked Smart Incentive;
    // add-on products are charged once. The incentive comes off BEFORE the
    // coupon, the coins and the GST split.
    // Rented items ride with the seat too, charged once at full price.
    rentals = await resolveRentalLines(pod, input.selected_rentals ?? [], seats);
    const incentivePct = await smartIncentiveService.pctForCheckout(pod, userId);
    ({ smartIncentive, payableAmount } = pricePodBooking(
      pod,
      seats,
      products.total + rentals.total,
      incentivePct
    ));
  }
  if (!payableAmount || payableAmount <= 0)
    throw new GraphQLError('Amount must be greater than 0', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  return { pod, payableAmount, description, products, seats, smartIncentive, rentals };
}

/**
 * Price a checkout end to end — the payable, the coupon, the coins — and the
 * metadata it is recorded with. The dummy and live gateways share it, so the
 * two can never price the same cart differently. Rented items are charged in
 * full: neither the coupon nor the coins touch them.
 */
async function priceCheckout(input: Parameters<typeof resolvePayable>[0], userId: string) {
  const payable = await resolvePayable(input, userId);
  const uncharged = payable.rentals.total;
  const untaxed = payable.rentals.untaxed;
  const discountsOff = round2(payable.smartIncentive.amount);
  const gstPct = payable.pod ? await podGstPct(payable.pod) : undefined;
  const couponed = await applyCoupon(input, payable.payableAmount, userId, discountsOff, uncharged, untaxed, gstPct);
  const { quote, coinsRedeemed } = await applyCoins(input.redeem_coins, userId, couponed.quote, uncharged, untaxed);
  assertTotalAsShown(quote.total, input.expected_total);
  const booking_terms = await bookingTermsService.get(input.pod_id, payable.products.lines.map((line) => line.product_id));
  const metadata = {
    // What the guest was shown before paying, kept as it stood.
    booking_terms,
    ...paymentMetadata(input, payable.pod, payable.products, payable.rentals),
    original_total: couponed.originalTotal,
  };
  return { ...payable, ...couponed, quote, coinsRedeemed, metadata };
}

/** Group cart selections by their pod so each pod's own product_requests
 * snapshot + per-pod stock gate apply (a unified cart may span pods). */
function groupItemsByPod(items: any[]): Map<string, any[]> {
  const byPod = new Map<string, any[]>();
  for (const item of items) {
    const podId = String(item?.pod_id || '');
    if (!podId) {
      throw new GraphQLError('Each cart item needs a pod', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const arr = byPod.get(podId) ?? [];
    arr.push(item);
    byPod.set(podId, arr);
  }
  return byPod;
}

interface ProductPayableResolution {
  lines: ResolvedProductLine[];
  productsTotal: number;
  needs_shipping: boolean;
  shipping: { total: number; breakup: any[]; all_quoted: boolean };
  deliveryPincode: string;
  bookingTerms: BookingTerms;
}

/** Price a product cart's lines, each pod's through its own resolver so every gate (variant/stock/sold_count) applies. */
async function resolveCartLines(items: Parameters<typeof groupItemsByPod>[0]) {
  if (items.length === 0) {
    throw new GraphQLError('Your cart is empty', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const byPod = groupItemsByPod(items);
  const lines: ResolvedProductLine[] = [];
  let productsTotal = 0;
  let needsShipping = false;
  for (const [podId, podItems] of byPod) {
    const pod = Types.ObjectId.isValid(podId) ? await PodModel.findById(podId) : null;
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
    const resolution = await resolveProductLines(pod, podItems);
    lines.push(...resolution.lines);
    productsTotal = round2(productsTotal + resolution.total);
    if (resolution.needs_shipping) needsShipping = true;
  }
  return { lines, productsTotal, needsShipping };
}

/**
 * Resolve a standalone product cart (possibly spanning multiple pods) into
 * priced, invoice-ready lines + the live ShipRocket delivery charge, requiring
 * a delivery address whenever any line ships.
 */
async function resolveProductPayable(input: any): Promise<ProductPayableResolution> {
  const items: any[] = Array.isArray(input.items) ? input.items : [];
  const { lines, productsTotal, needsShipping } = await resolveCartLines(items);
  if (needsShipping && !hasShipTo(input.shipping_address)) {
    throw new GraphQLError('A delivery address is required for shipped products', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  const deliveryPincode = String(input.delivery_pincode || input.shipping_address?.pincode || '');
  if (needsShipping) {
    // A brand with a delivery area does not ship outside it — refuse before any
    // payment is created rather than book a parcel no courier will carry.
    const { brandDeliveryPincodeService } = await import('@modules/venues/ecommBrand/brandDeliveryPincode.service');
    await brandDeliveryPincodeService.assertShippedProductsDeliverTo(
      lines.map((l) => l.product_id),
      deliveryPincode
    );
  }
  const { shiprocketService } = await import('@modules/commerce/shiprocket/shiprocket.service');
  const [shipping, bookingTerms] = await Promise.all([
    shiprocketService.quoteShipping(items, deliveryPincode),
    bookingTermsService.get(null, lines.map((line) => line.product_id)),
  ]);
  return { lines, productsTotal, needs_shipping: needsShipping, shipping, deliveryPincode, bookingTerms };
}

/** Coupon + GST for a product cart: the discount applies to the product subtotal
 * only; shipping is added after, and GST is extracted inclusive from the whole. */
async function applyProductCoupon(
  input: any,
  resolution: Pick<ProductPayableResolution, 'lines' | 'productsTotal' | 'shipping'>,
  userId: string
) {
  const { productsTotal } = resolution;
  const shippingCharge = resolution.shipping.total;
  const fs = await getFinanceSettings();
  const goods = resolution.lines.map((l) => ({ amount: l.gross, hsn: l.hsn_code ?? '' }));
  const gstPctFor = (goodsPaid: number) => cartGstPct(fs, goods, goodsPaid, shippingCharge);
  const gross = round2(productsTotal + shippingCharge);
  const originalQuote = await computeQuote(gross, { gstPct: gstPctFor(productsTotal) });
  const code = (input.coupon_code || '').trim();
  if (!code) {
    return { quote: originalQuote, originalTotal: originalQuote.total, couponCode: null as string | null, couponDiscount: 0 };
  }
  // POD-scoped coupons correctly reject here (pod id is null for a product cart).
  const result = await couponService.evaluate(code, null, productsTotal, userId);
  if (!result.ok) {
    throw new GraphQLError(result.message ?? 'Invalid coupon', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const goodsPaid = Number(result.final_total) || 0;
  const quote = await computeQuote(round2(goodsPaid + shippingCharge), { gstPct: gstPctFor(goodsPaid) });
  return {
    quote,
    originalTotal: originalQuote.total,
    couponCode: result.coupon!.code,
    couponDiscount: round2(originalQuote.total - quote.total),
  };
}

/** Metadata blob for a standalone product payment (no pod ticket). Drives the
 * per-pod/per-warehouse product-order split + the invoice's delivery line. */
const productPaymentMetadata = (input: any, resolution: ProductPayableResolution) => ({
  source: 'app_product_checkout',
  booking_terms: resolution.bookingTerms,
  checkout_url: input.checkout_url,
  pod_id: null,
  ticket_amount: null,
  product_cost_total: resolution.productsTotal,
  selected_products: input.items ?? [],
  product_lines: resolution.lines,
  fulfilment_method: input.fulfilment_method ?? 'PICKUP',
  shipping_address: input.shipping_address ?? null,
  delivery_pincode: resolution.deliveryPincode,
  shipping: resolution.shipping,
});

/** Metadata blob for a gift card purchase — the frozen facts the issue leg
 * replays on payment success, never the client's word at that later moment. */
const giftCardPaymentMetadata = (input: any, facts: GiftCardPurchaseFacts) => ({
  source: 'app_giftcard_checkout',
  checkout_url: input.checkout_url,
  pod_id: null,
  gift_card: facts,
});

/** A gift card charges exactly its face value — every card of the order, plus
 * the flat delivery fee once on a physical order: no platform fee and no GST at
 * sale (a prepaid instrument is taxed when the goods are bought with it), and
 * no coupon or coin discounts — stored value must not buy stored value. */
async function giftCardQuote(facts: GiftCardPurchaseFacts): Promise<QuoteBreakup> {
  const fs = await getFinanceSettings();
  const amount = factsTotal(facts);
  // Face values are whole rupees, so this adds nothing today — but a gift card
  // is a payment like any other, and no payment is charged in paise.
  const bill = roundUpBill(amount);
  return {
    subtotal: round2(amount),
    platform_fee_pct: 0,
    platform_fee_amount: 0,
    gst_pct: 0,
    gst_amount: 0,
    total: bill.rounded,
    round_off: bill.round_off,
    currency_symbol: fs.currency_symbol,
    dummy_mode: fs.dummy_mode,
  };
}

/** The payment row's human line. Payment descriptions are server-side English
 * data, like 'Pod booking · …' — clients localize their own UI copy. */
const giftCardDescription = (facts: GiftCardPurchaseFacts) => {
  const count = factsQuantity(facts);
  const label = facts.design_name || facts.scope_name || 'Pod Shop';
  return count > 1 ? `Gift cards · ${label} × ${count}` : `Gift card · ${label}`;
};

export interface RazorpaySheetArgs {
  paymentDocId: string;
  keyId: string;
  orderId: string;
  amountPaise: number;
  businessName: string;
  description: string;
  input: any;
  currencySymbol: string;
  total: number;
  free: boolean;
  payment: any;
}

/** Open the Razorpay order; when Razorpay will not, the coupon use held for it goes back. */
async function openCouponedOrder(couponCode: string | null, order: Parameters<typeof createRazorpayOrder>[0]) {
  try {
    return await createRazorpayOrder(order);
  } catch (error) {
    // The receipt is the payment id the use was held under.
    await couponService.release(couponCode, order.receipt);
    throw error;
  }
}

/** Build the RazorpayOrder sheet payload the client opens (shared by the pod +
 * product live-checkout flows). */
export function razorpaySheet(a: RazorpaySheetArgs) {
  return {
    payment_doc_id: a.paymentDocId,
    key_id: a.keyId,
    order_id: a.orderId,
    amount: a.amountPaise,
    currency: 'INR',
    name: a.businessName,
    description: a.description,
    prefill_email: a.input.contact_email,
    prefill_contact: a.input.contact_phone_number ?? '',
    currency_symbol: a.currencySymbol,
    total: a.total,
    free: a.free,
    payment: a.payment,
  };
}

/**
 * Phase 2 of finalization — the invoice PDF, the receipt email and the
 * ShipRocket call. Deliberately NOT awaited: the booking core is already
 * committed, so the mutation answers the moment the money and the seat agree
 * instead of holding the buyer while a third party is written to.
 *
 * Anything that fails here leaves the payment at CORE_DONE for the reconciler.
 */
function deferSideEffects(paymentDocId: string, component: string): void {
  paymentFinalizer
    .runSideEffects(paymentDocId)
    .catch((error) =>
      logs.server.error('payment', component, { error, msg: 'Deferred side effects failed' })
    );
}

/** Re-read after the finalizer's own write, so the response carries the promoted
 * status + the invoice number rather than the pre-finalize snapshot. */
async function reloadPub(paymentDocId: string) {
  const fresh = await PaymentModel.findById(paymentDocId);
  if (!fresh) throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
  return toPub(fresh);
}

/** Capture + phase 1, then hand phase 2 off. Every gateway funnels through here. */
export async function settle(paymentDocId: string, methodLabel: string, component: string) {
  await paymentFinalizer.finalizePayment(paymentDocId, methodLabel);
  deferSideEffects(paymentDocId, component);
  return reloadPub(paymentDocId);
}

/** What the Razorpay sheet hands back for a verify. */
interface RazorpayVerifyInput {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** The checkout signature for this payment's order, checked against the account that opened it. */
function checkRazorpaySignature(doc: IPayment, input: RazorpayVerifyInput): Promise<boolean> {
  return verifyRazorpaySignature({
    orderId: input.razorpay_order_id,
    paymentId: input.razorpay_payment_id,
    signature: input.razorpay_signature,
    // The account that opened the order — a surface may choose one other than the default.
    account: doc.metadata?.razorpay_account,
  });
}

/**
 * A verify for a payment that already settled on exactly this order and this
 * Razorpay payment — a client retry, a double tap, an app resumed after the
 * sheet closed. Once settled, `gateway_ref` holds the payment id (verify and the
 * reconciler both move it there), so the order id now lives only in metadata.
 */
function isRepeatOfSettledVerify(doc: IPayment, input: RazorpayVerifyInput): boolean {
  return (
    doc.status === 'SUCCESS' &&
    Boolean(input.razorpay_payment_id) &&
    doc.gateway_ref === input.razorpay_payment_id &&
    doc.metadata?.razorpay_payment_id === input.razorpay_payment_id &&
    doc.metadata?.razorpay_order_id === input.razorpay_order_id
  );
}

/**
 * Answer a repeat verify with the payment as it stands, writing nothing. The
 * signature is still checked: matching ids alone are not proof of payment.
 */
async function answerRepeatVerify(doc: IPayment, input: RazorpayVerifyInput, component: string) {
  if (!(await checkRazorpaySignature(doc, input))) {
    logs.server.warn('payment', component, {
      payment_id: doc.payment_id,
      msg: 'Razorpay signature refused on a repeat verify of a settled payment',
    });
    throw new GraphQLError('Payment signature verification failed', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return toPub(doc);
}

/**
 * A verify for a capture the `payment.captured` webhook (or the reconciler)
 * already adopted, while its booking is still being written or after it failed.
 * The webhook usually lands within the same second as the buyer's own verify,
 * so this is the normal race, not an edge: without it the buyer who just paid
 * would be told "Payment/order mismatch".
 */
function isAdoptedCapture(doc: IPayment, input: RazorpayVerifyInput): boolean {
  return (
    doc.status === 'PENDING' &&
    Boolean(input.razorpay_payment_id) &&
    doc.gateway_ref === input.razorpay_payment_id &&
    doc.metadata?.razorpay_order_id === input.razorpay_order_id
  );
}

/**
 * Answer that verify from the same finalizer, never a second booking: the
 * finalizer is idempotent and waits out the adopter's transaction. A capture
 * whose booking FAILED is not re-run — its money is being refunded
 * automatically, so the buyer gets the failure, not a seat bought twice.
 */
async function settleAdoptedCapture(doc: IPayment, input: RazorpayVerifyInput, component: string) {
  if (!(await checkRazorpaySignature(doc, input))) {
    throw new GraphQLError('Payment signature verification failed', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (doc.finalize_state === 'FAILED') {
    throw new GraphQLError(doc.finalize_error || 'Payment could not be completed', {
      extensions: { code: 'PAYMENT_NOT_COMPLETED' },
    });
  }
  return settle(String(doc._id), 'Razorpay', component);
}

/**
 * The other dates of a multi-date booking of a (now retired) recurring pod,
 * kept so a booking paid before the retirement still settles: one Razorpay
 * order paid for every date, and each date has its own payment, so once the
 * first date's payment is proven the rest are settled on the same proof. A
 * date already settled — by an earlier verify or the reconciler — is skipped.
 */
async function settleGroupSiblings(primary: IPayment, razorpayPaymentId: string, orderId: string, component: string) {
  const groupId = primary.metadata?.checkout_group?.id;
  if (!groupId) return;
  const siblings = await PaymentModel.find({
    'metadata.checkout_group.id': groupId,
    _id: { $ne: primary._id },
    status: 'PENDING',
  });
  for (const sibling of siblings) {
    sibling.gateway_ref = razorpayPaymentId;
    (sibling as any).metadata = {
      ...(sibling as any).metadata,
      razorpay_order_id: orderId,
      razorpay_payment_id: razorpayPaymentId,
    };
    await sibling.save();
    await settle(String(sibling._id), 'Razorpay', component);
  }
}

/** How long to give Razorpay's automatic capture before a second look. */
const CAPTURE_RECHECK_MS = 1500;
const CAPTURE_LOOKUP_TIMEOUT_MS = 6000;

/** Razorpay's own word on this payment, or null when it could not be asked. */
async function gatewayPayment(doc: IPayment, input: RazorpayVerifyInput, component: string) {
  try {
    return await fetchRazorpayPayment(input.razorpay_payment_id, doc.metadata?.razorpay_account, CAPTURE_LOOKUP_TIMEOUT_MS);
  } catch (error) {
    logs.server.warn('payment', component, {
      error,
      payment_id: doc.payment_id,
      msg: 'Razorpay could not be asked whether this payment was captured; settling on its signature',
    });
    return null;
  }
}

/**
 * A valid signature proves Razorpay accepted the payment, not that it took the
 * money: an AUTHORIZED payment is returned to the buyer unless it is captured.
 * So Razorpay is asked, twice when the capture may only be a moment away. Not
 * captured (or another order's payment) leaves ours PENDING, and the webhook or
 * the reconciler books it the moment the capture lands. A Razorpay that does
 * not answer must not strand a buyer who paid: the signature then settles it,
 * as it always did.
 */
async function assertCaptured(doc: IPayment, input: RazorpayVerifyInput, component: string): Promise<void> {
  let seen = await gatewayPayment(doc, input, component);
  if (seen?.status === 'authorized') {
    await new Promise((resolve) => setTimeout(resolve, CAPTURE_RECHECK_MS));
    seen = await gatewayPayment(doc, input, component);
  }
  if (!seen || (seen.status === 'captured' && seen.order_id === input.razorpay_order_id)) return;
  await recordPaymentEvent({
    paymentDocId: doc._id,
    type: 'VERIFY_FAILED',
    source: 'SERVER',
    data: {
      razorpay_order_id: input.razorpay_order_id,
      razorpay_payment_id: input.razorpay_payment_id,
      gateway_status: seen.status,
      gateway_order_id: seen.order_id,
      component,
    },
  });
  throw new GraphQLError(
    'Razorpay has not confirmed this payment yet. If money was taken, your booking is made as soon as it is confirmed.',
    { extensions: { code: 'PAYMENT_NOT_CAPTURED' } }
  );
}

/**
 * Check a Razorpay checkout's signature and, when it holds, hand the payment to
 * the finalizer. The caller has already decided the payment is theirs to verify
 * — an account's own payment, or a pet-store guest's by its cart — because the
 * signature proves the money moved, not who is asking.
 */
export async function verifyRazorpayAndSettle(doc: IPayment, input: any, component: string) {
  if (doc.gateway !== 'RAZORPAY')
    throw new GraphQLError('Payment/order mismatch', { extensions: { code: 'BAD_USER_INPUT' } });
  if (isRepeatOfSettledVerify(doc, input)) return answerRepeatVerify(doc, input, component);
  if (isAdoptedCapture(doc, input)) return settleAdoptedCapture(doc, input, component);
  if (doc.gateway_ref !== input.razorpay_order_id)
    throw new GraphQLError('Payment/order mismatch', { extensions: { code: 'BAD_USER_INPUT' } });
  if (doc.status === 'SUCCESS') {
    await settleGroupSiblings(doc, String(doc.metadata?.razorpay_payment_id ?? doc.gateway_ref), input.razorpay_order_id, component);
    return toPub(doc);
  }

  const ok = await checkRazorpaySignature(doc, input);
  if (!ok) {
    // A bad signature proves only that THIS request is not proof of payment —
    // not that Razorpay took no money. It used to mark the payment FAILED, and
    // the reconciler adopts only PENDING captures, so one garbled or forged
    // verify stranded a real capture: the buyer charged, no booking, nobody
    // told. The payment stays PENDING (the reconciler asks Razorpay itself) and
    // the refused attempt is recorded for Finance. Conditional on PENDING so a
    // late bad verify can never touch a payment that has since settled.
    await PaymentModel.updateOne(
      { _id: doc._id, status: 'PENDING' },
      {
        $set: { 'metadata.verify_failed_at': new Date().toISOString() },
        $inc: { 'metadata.verify_failures': 1 },
      }
    );
    logs.server.warn('payment', component, {
      payment_id: doc.payment_id,
      msg: 'Razorpay signature refused — payment left PENDING for the reconciler',
    });
    // Audit trail only (never throws): a refused verify is a step Finance reads.
    await recordPaymentEvent({
      paymentDocId: doc._id,
      type: 'VERIFY_FAILED',
      source: 'SERVER',
      data: { razorpay_order_id: input.razorpay_order_id, razorpay_payment_id: input.razorpay_payment_id, component },
    });
    throw new GraphQLError('Payment signature verification failed', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  await assertCaptured(doc, input, component);

  // Only the gateway's own facts are written here — the status, paid_at and
  // invoice number all belong to the finalizer, which is the single place a
  // payment is ever promoted. Named fields, never the whole metadata: `doc` was
  // read before Razorpay was asked, and saving that copy back erased whatever was
  // stamped meanwhile — a refund already under way included.
  await PaymentModel.updateOne(
    { _id: doc._id },
    {
      $set: {
        gateway_ref: input.razorpay_payment_id,
        'metadata.razorpay_order_id': input.razorpay_order_id,
        'metadata.razorpay_payment_id': input.razorpay_payment_id,
      },
    }
  );
  await recordPaymentEvent({
    paymentDocId: doc._id,
    type: 'CAPTURED',
    source: 'SERVER',
    data: { razorpay_order_id: input.razorpay_order_id, razorpay_payment_id: input.razorpay_payment_id, component },
    dedupeKey: `captured:${String(doc._id)}:${input.razorpay_payment_id}`,
  });
  const settled = await settle(String(doc._id), 'Razorpay', component);
  await settleGroupSiblings(doc, input.razorpay_payment_id, input.razorpay_order_id, component);
  return settled;
}

type PaymentListFilter = { status?: string; user_id?: string; pod_id?: string; search?: string };

/** Mongo match for a PaymentFilterInput — shared by the list query and the KPI totals. */
const buildListFilter = async (filter?: PaymentListFilter) => {
  const q: any = {};
  if (filter?.status) q.status = filter.status;
  if (filter?.user_id) q.user_id = new Types.ObjectId(filter.user_id);
  if (filter?.pod_id) q.pod_id = new Types.ObjectId(filter.pod_id);
  if (filter?.search) {
    const r = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i');
    q.$or = [
      { payment_id: r },
      { invoice_no: r },
      { user_name: r },
      { user_email: r },
      ...RAZORPAY_ID_SEARCH_FIELDS.map((path) => ({ [path]: r })),
      // The pod's title, and a pasted payment or pod id — same as the table.
      ...(await paymentSearchAlso(filter.search)),
    ];
  }
  return q;
};

/**
 * Tell the payer their money is coming back.
 *
 * This path — an operator refunding a payment from Finance — wrote REFUNDED to
 * the document and told nobody at all, whatever had been paid for. `pod-refund`
 * exists but is sent from the pod-cancellation flow only, so a refunded shop
 * order, gift card or manually-reversed booking was silent.
 *
 * Best-effort: the refund is already recorded, and a mailbox outage must not
 * make an operator think it was not.
 */
/** The WhatsApp beside the refund email — the payer's account, when there is one. */
async function whatsappRefund(doc: IPayment, refundDays: string): Promise<void> {
  if (!doc.user_id) return;
  const users = await loadNotifyRecipients([doc.user_id]);
  const user = users.get(String(doc.user_id)) ?? null;
  const name = doc.user_name || recipientName(user);
  await whatsappService.send({
    event: 'USER_REFUND_PROCESSED',
    entityId: `payment:${doc.payment_id}`,
    user,
    name,
    params: [
      name,
      `${doc.currency_symbol}${doc.total.toFixed(2)}`,
      doc.description || doc.invoice_no || doc.payment_id,
      refundDays,
    ],
  });
}

// Exported for Finance › Failed Payments, whose refunds tell the buyer the same way.
export async function mailRefund(doc: IPayment, reason?: string): Promise<void> {
  try {
    if (!doc.user_email) return;
    const [fs, urls] = await Promise.all([getFinanceSettings(), getUrlConfigs()]);
    await whatsappRefund(doc, String(fs.refund_processing_days));
    await sendEmail({
      to: doc.user_email,
      subject: `Refund initiated — ${doc.invoice_no || doc.payment_id}`,
      template: 'order-refund',
      category: 'billing',
      vars: {
        name: doc.user_name || 'there',
        order_no: doc.invoice_no || doc.payment_id,
        amount: `${doc.currency_symbol}${doc.total.toFixed(2)}`,
        reason: reason || doc.description || '',
        refund_days: String(fs.refund_processing_days),
        order_url: urls.appUrl,
      },
    });
  } catch (error) {
    logs.server.warn('payment', 'mailRefund', { error, payment_id: doc.payment_id });
  }
}

export const paymentService = {
  /**
   * The checkout preview. For a pod it prices the ticket × seats server-side
   * rather than trusting the amount the client typed — the preview and the
   * charge must never be able to disagree about what a seat costs.
   */
  async quoteCheckout(input: { amount: number; pod_id?: string | null; seats?: number | null }, userId?: string) {
    const seats = normalizeSeats(input.seats);
    // Single-seat quotes keep their exact previous behaviour (the caller's
    // amount already carries any add-on products), less only the caller's
    // unlocked Smart Incentive on the one ticket; the multi-seat case needs the
    // server to re-price, and only the ticket multiplies.
    // Settled like a charge with no coins, so the preview carries the same
    // whole-rupee total and round-off a checkout of this amount would.
    const settled = async (amount: number, gstPct?: number) =>
      (await applyCoins(0, null, await computeQuote(amount, { gstPct }))).quote;
    if (!input.pod_id) {
      return { ...(await settled(input.amount)), ...quoteDiscounts(NO_SMART_INCENTIVE) };
    }
    const pod = await PodModel.findById(input.pod_id).select(
      'club_id pod_type pod_amount no_of_spots pod_attendees extra_seats smart_incentive_enabled smart_incentive_pct'
    );
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
    const incentivePct = await smartIncentiveService.pctForCheckout(pod, userId);
    const gstPct = await podGstPct(pod);
    if (seats <= 1) {
      const smartIncentive = smartIncentiveFor(Number(pod.pod_amount || 0), incentivePct);
      const amount = round2((Number(input.amount) || 0) - smartIncentive.amount);
      return { ...(await settled(amount, gstPct)), ...quoteDiscounts(smartIncentive) };
    }
    clampSeatsForPod(pod, seats);
    const ticket = Number(pod.pod_amount || 0);
    const extras = Math.max(round2(Number(input.amount) || 0) - ticket, 0);
    const priced = pricePodBooking(pod, seats, extras, incentivePct);
    return { ...(await settled(priced.payableAmount, gstPct)), ...quoteDiscounts(priced.smartIncentive) };
  },

  async list(filter?: PaymentListFilter, limit = 200, scope: PodScope = null) {
    const docs = await PaymentModel.find(combineFilters(scope ?? {}, await buildListFilter(filter))).sort({ created_at: -1 }).limit(limit);
    return docs.map(toPub);
  },

  /**
   * Filter-wide KPI totals for the finance Payment Logs cards. Applies the same
   * PaymentFilterInput as `list` but aggregates over EVERY matching document
   * (no row cap), counting SUCCESS money only — so a filter narrowed to another
   * status matches nothing, exactly like SUCCESS-only cards over that list.
   */
  async totals(filter?: PaymentListFilter, shop?: PaymentShop | null, scope: PodScope = null) {
    const empty = { count: 0, gross: 0, fee: 0, gst: 0, smart_incentive_total: 0 };
    const q = await buildListFilter(filter);
    if (q.status && q.status !== 'SUCCESS') return empty;
    q.status = 'SUCCESS';
    // One shop's cards: AND-ed with the shop's own filter, never merged into
    // it — both sides can carry an `$or` (the search, the pod shop's rule).
    const match = combineFilters(scope ?? {}, shop ? { $and: [PAYMENT_SHOP_FILTER[shop], q] } : q);
    const [row] = await PaymentModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          gross: { $sum: '$total' },
          fee: { $sum: '$platform_fee_amount' },
          gst: { $sum: '$gst_amount' },
          // Already off `gross` — reported so the gap to list price is explained.
          smart_incentive_total: { $sum: { $ifNull: ['$smart_incentive_amount', 0] } },
        },
      },
    ]);
    if (!row) return empty;
    return {
      count: row.count,
      gross: round2(row.gross),
      fee: round2(row.fee),
      gst: round2(row.gst),
      smart_incentive_total: round2(row.smart_incentive_total),
    };
  },

  /** Server-side table page (search/filter/sort/paginate) for the paymentsTable query. */
  async table(input?: TableQueryInput | null, scope: PodScope = null) {
    const { docs, total, page, page_size } = await runTableQuery<IPayment>(
      PaymentModel,
      scope ?? {},
      input,
      PAYMENT_TABLE_CONFIG,
      { searchAlso: await paymentSearchAlso(input?.search) }
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /**
   * The same table page as `table`, permanently narrowed to ONE pod.
   *
   * The pod filter is the BASE filter, not something the caller supplies, so a
   * caller who may only see one pod's money cannot widen it through the query
   * input the way `table` allows. Used by the club-admin pod detail, whose
   * reader is trusted with their own club and nothing else.
   */
  /**
   * The same table page, narrowed to the pet store's own payments — the base
   * filter is the store channel frozen on every store payment, so the ecomm
   * console (ECOMM_MANAGER, not a Finance role) can never widen it to a pod's
   * money through the query input.
   */
  async tableForStore(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IPayment>(
      PaymentModel,
      { 'metadata.store.channel': 'PET_STORE' },
      input,
      PAYMENT_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /**
   * Finance's payment log for ONE shop — the pod shop or the pet store, never
   * both. The shop is the BASE filter (payment.source.ts), so nothing in the
   * query input can widen a pod-shop log into the pet store's or back.
   */
  async tableForShop(shop: PaymentShop, input: TableQueryInput | null | undefined, scope: PodScope) {
    const { docs, total, page, page_size } = await runTableQuery<IPayment>(
      PaymentModel,
      combineFilters(scope ?? {}, PAYMENT_SHOP_FILTER[shop]),
      input,
      PAYMENT_TABLE_CONFIG,
      { searchAlso: await paymentSearchAlso(input?.search) }
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async tableForPod(podDocId: string, input?: TableQueryInput | null) {
    if (!Types.ObjectId.isValid(podDocId)) {
      return { rows: [], total: 0, page: 1, page_size: 0 };
    }
    const { docs, total, page, page_size } = await runTableQuery<IPayment>(
      PaymentModel,
      { pod_id: new Types.ObjectId(podDocId) },
      input,
      PAYMENT_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async getById(id: string) {
    const d = await PaymentModel.findById(id);
    return d ? toPub(d) : null;
  },

  async listForUser(userId: string) {
    const docs = await PaymentModel.find({ user_id: new Types.ObjectId(userId) }).sort({
      created_at: -1,
    });
    return docs.map(toPub);
  },

  /**
   * One of the buyer's OWN payments.
   *
   * `getById` is admin-only, so a client that needed to re-read a single payment
   * had to pull the buyer's entire history and scan it — and the one moment it
   * does that is the confirmation poll, i.e. exactly when the API is already
   * degraded. Ownership is part of the filter rather than a check after the
   * read, so a guessed id is indistinguishable from one that does not exist.
   */
  async getForUser(paymentDocId: string, userId: string) {
    if (!Types.ObjectId.isValid(paymentDocId)) return null;
    const d = await PaymentModel.findOne({
      _id: new Types.ObjectId(paymentDocId),
      user_id: new Types.ObjectId(userId),
    });
    return d ? toPub(d) : null;
  },

  async dummyCheckout(input: any, userId: string) {
    const fs = await getFinanceSettings();
    await assertDummyGatewayAllowed(fs.dummy_mode);
    const user = await UserModel.findById(userId);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    const { description, smartIncentive, quote, couponCode, couponDiscount, coinsRedeemed, metadata } =
      await priceCheckout(input, userId);

    // Created PENDING even on the happy path: the finalizer is the only thing
    // that promotes a payment to SUCCESS, so there is exactly one promotion
    // path however the money arrived.
    const failed = !!input.simulate_failure;
    const payment_id = newPaymentId();
    if (!failed) await couponService.reserve(couponCode, { payment_id, userId });
    const doc = await PaymentModel.create({
      payment_id,
      invoice_no: null,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: input.pod_id ? 'POD' : 'OTHER',
      pod_id: input.pod_id ? new Types.ObjectId(input.pod_id) : null,
      description,
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: couponCode,
      coupon_discount: couponDiscount,
      coins_redeemed: coinsRedeemed,
      smart_incentive_amount: smartIncentive.amount,
      smart_incentive_pct: smartIncentive.pct,
      status: failed ? 'FAILED' : 'PENDING',
      gateway: 'DUMMY',
      gateway_ref: failed ? null : `dummy_${Date.now()}`,
      paid_at: null,
      metadata,
    });

    if (failed) return toPub(doc);
    return settle(String(doc._id), 'Dummy Gateway', 'dummyCheckout');
  },

  /** Step 1 of live checkout: create a Razorpay order + a PENDING payment row,
   * and return everything the client needs to open the Razorpay sheet. */
  async createRazorpayCheckout(input: any, userId: string) {
    // Independent reads, so the buyer waits for the slowest one rather than all three in turn.
    const [fs, { keyId }, user] = await Promise.all([
      getFinanceSettings(),
      getRazorpayKeys(),
      UserModel.findById(userId),
    ]);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    const { description, smartIncentive, quote, couponCode, couponDiscount, coinsRedeemed, metadata } =
      await priceCheckout(input, userId);
    const payment_id = newPaymentId();
    await couponService.reserve(couponCode, { payment_id, userId });
    const base = {
      payment_id,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: input.pod_id ? 'POD' : 'OTHER',
      pod_id: input.pod_id ? new Types.ObjectId(input.pod_id) : null,
      description,
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: couponCode,
      coupon_discount: couponDiscount,
      coins_redeemed: coinsRedeemed,
      smart_incentive_amount: smartIncentive.amount,
      smart_incentive_pct: smartIncentive.pct,
    };
    // Nothing left to charge (100%-off coupon, or coins covering the whole
    // bill) → finalize immediately and skip the gateway. The pod's own
    // discounts never get here: a tier tops out below 100% and the Smart
    // Incentive at 90%, and they compound rather than add.
    if (quote.total <= 0) {
      const settlement = freeSettlement(couponCode);
      const freeDoc = await PaymentModel.create({
        ...base,
        invoice_no: null,
        status: 'PENDING',
        gateway: settlement.gateway,
        gateway_ref: `free_${Date.now()}`,
        paid_at: null,
        metadata,
      });
      return razorpaySheet({
        paymentDocId: String(freeDoc._id),
        keyId,
        orderId: '',
        amountPaise: 0,
        businessName: fs.business_name,
        description,
        input,
        currencySymbol: quote.currency_symbol,
        total: 0,
        free: true,
        payment: await settle(String(freeDoc._id), settlement.label, 'createRazorpayCheckout'),
      });
    }

    const amountPaise = Math.round(quote.total * 100);
    const order = await openCouponedOrder(couponCode, {
      amountPaise,
      currency: 'INR',
      receipt: payment_id,
      notes: { pod_id: input.pod_id || '', user_id: String(user._id) },
    });

    const doc = await PaymentModel.create({
      ...base,
      invoice_no: null,
      status: 'PENDING',
      gateway: 'RAZORPAY',
      gateway_ref: order.id,
      paid_at: null,
      metadata: { ...metadata, razorpay_order_id: order.id },
    });
    await recordPaymentEvent({
      paymentDocId: doc._id,
      type: 'ORDER_CREATED',
      source: 'SERVER',
      data: { razorpay_order_id: order.id, amount_paise: amountPaise, target_type: base.target_type },
    });

    return razorpaySheet({
      paymentDocId: String(doc._id),
      keyId,
      orderId: order.id,
      amountPaise,
      businessName: fs.business_name,
      description,
      input,
      currencySymbol: quote.currency_symbol,
      total: quote.total,
      free: false,
      payment: null,
    });
  },

  /**
   * Step 2 of live checkout: verify the signature, then finalize the payment.
   *
   * Returns as soon as the booking core has committed. Everything slow — the
   * invoice PDF, SMTP, ShipRocket — is deferred, because this call used to hold
   * the buyer's phone open through all three and time out.
   */
  async verifyRazorpayCheckout(input: any, userId: string) {
    const doc = await PaymentModel.findById(input.payment_doc_id);
    if (!doc) throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
    if (String(doc.user_id) !== String(userId))
      throw new GraphQLError('Not your payment', { extensions: { code: 'FORBIDDEN' } });
    return verifyRazorpayAndSettle(doc, input, 'verifyRazorpayCheckout');
  },

  /** Live ShipRocket delivery estimate for a product cart (preview only). The
   * charged amount is recomputed server-side at checkout, never trusted from here. */
  async productShippingQuote(input: any) {
    const items = Array.isArray(input.items) ? input.items : [];
    const deliveryPincode = String(input.delivery_pincode || '');
    const fs = await getFinanceSettings();
    const { shiprocketService } = await import('@modules/commerce/shiprocket/shiprocket.service');
    const quote = await shiprocketService.quoteShipping(items, deliveryPincode);
    return {
      total: quote.total,
      currency_symbol: fs.currency_symbol,
      all_quoted: quote.all_quoted,
      lines: quote.breakup,
    };
  },

  /**
   * The GST a shop order's invoice will show, priced by the same code the
   * checkout charges with. Null while neither the shop nor the delivery rate is
   * on: the general rate the app already previews is then the bill's rate.
   */
  async productCheckoutGst(input: ProductCheckoutGstDTO, userId: string) {
    if (cartGstPct(await getFinanceSettings(), [], 0, 0) === undefined) return null;
    const { lines, productsTotal } = await resolveCartLines(input.items);
    const shipping = { total: input.delivery_charge, breakup: [], all_quoted: true };
    const { quote } = await applyProductCoupon(input, { lines, productsTotal, shipping }, userId);
    return { gst_pct: quote.gst_pct, gst_amount: quote.gst_amount };
  },

  /** Standalone product-cart checkout via the dummy gateway (no pod ticket). */
  async dummyProductCheckout(input: any, userId: string) {
    const fs = await getFinanceSettings();
    await assertDummyGatewayAllowed(fs.dummy_mode);
    const user = await UserModel.findById(userId);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    const resolution = await resolveProductPayable(input);
    const {
      quote: couponedQuote,
      originalTotal,
      couponCode,
      couponDiscount,
    } = await applyProductCoupon(input, resolution, userId);
    const quote = await priceShopOrder(input.redeem_coins, userId, couponedQuote);
    assertTotalAsShown(quote.total, input.expected_total, CART_REFRESH);

    // PENDING until the finalizer promotes it — see dummyCheckout.
    const failed = !!input.simulate_failure;
    const payment_id = newPaymentId();
    if (!failed) await couponService.reserve(couponCode, { payment_id, userId });
    const doc = await PaymentModel.create({
      payment_id,
      invoice_no: null,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: 'PRODUCT',
      pod_id: null,
      description: input.description || 'Product order',
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: couponCode,
      coupon_discount: couponDiscount,
      coins_redeemed: 0,
      status: failed ? 'FAILED' : 'PENDING',
      gateway: 'DUMMY',
      gateway_ref: failed ? null : `dummy_${Date.now()}`,
      paid_at: null,
      metadata: { ...productPaymentMetadata(input, resolution), original_total: originalTotal },
    });

    if (failed) return toPub(doc);
    return settle(String(doc._id), 'Dummy Gateway', 'dummyProductCheckout');
  },

  /** Step 1 of live product-cart checkout: create a Razorpay order + a PENDING
   * PRODUCT payment. Verified via the shared verifyRazorpayPayment. */
  async createRazorpayProductCheckout(input: any, userId: string) {
    const fs = await getFinanceSettings();
    const { keyId } = await getRazorpayKeys();
    const user = await UserModel.findById(userId);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    const resolution = await resolveProductPayable(input);
    const {
      quote: couponedQuote,
      originalTotal,
      couponCode,
      couponDiscount,
    } = await applyProductCoupon(input, resolution, userId);
    const quote = await priceShopOrder(input.redeem_coins, userId, couponedQuote);
    assertTotalAsShown(quote.total, input.expected_total, CART_REFRESH);
    const payment_id = newPaymentId();
    await couponService.reserve(couponCode, { payment_id, userId });
    const description = input.description || 'Product order';
    const base = {
      payment_id,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: 'PRODUCT',
      pod_id: null,
      description,
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: couponCode,
      coupon_discount: couponDiscount,
      coins_redeemed: 0,
    };

    // Nothing left to charge (100%-off coupon, or coins covering the whole
    // bill) → finalize immediately and skip the gateway.
    if (quote.total <= 0) {
      const settlement = freeSettlement(couponCode);
      const freeDoc = await PaymentModel.create({
        ...base,
        invoice_no: null,
        status: 'PENDING',
        gateway: settlement.gateway,
        gateway_ref: `free_${Date.now()}`,
        paid_at: null,
        metadata: { ...productPaymentMetadata(input, resolution), original_total: originalTotal },
      });
      return razorpaySheet({
        paymentDocId: String(freeDoc._id),
        keyId,
        orderId: '',
        amountPaise: 0,
        businessName: fs.business_name,
        description,
        input,
        currencySymbol: quote.currency_symbol,
        total: 0,
        free: true,
        payment: await settle(
          String(freeDoc._id),
          settlement.label,
          'createRazorpayProductCheckout'
        ),
      });
    }

    const amountPaise = Math.round(quote.total * 100);
    const order = await openCouponedOrder(couponCode, {
      amountPaise,
      currency: 'INR',
      receipt: payment_id,
      notes: { kind: 'product', user_id: String(user._id) },
    });

    const doc = await PaymentModel.create({
      ...base,
      invoice_no: null,
      status: 'PENDING',
      gateway: 'RAZORPAY',
      gateway_ref: order.id,
      paid_at: null,
      metadata: { ...productPaymentMetadata(input, resolution), original_total: originalTotal, razorpay_order_id: order.id },
    });

    return razorpaySheet({
      paymentDocId: String(doc._id),
      keyId,
      orderId: order.id,
      amountPaise,
      businessName: fs.business_name,
      description,
      input,
      currencySymbol: quote.currency_symbol,
      total: quote.total,
      free: false,
      payment: null,
    });
  },

  /** Gift card purchase via the dummy gateway. The card itself is created only
   * by the finalizer's issue leg, from the facts frozen in the metadata. */
  async dummyGiftCardCheckout(input: any, userId: string) {
    const fs = await getFinanceSettings();
    await assertDummyGatewayAllowed(fs.dummy_mode);
    const user = await UserModel.findById(userId);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    await giftcardService.assertPurchaseEnabled();
    const facts = await giftcardService.purchaseFacts(input);
    const quote = await giftCardQuote(facts);
    assertTotalAsShown(quote.total, input.expected_total);

    // PENDING until the finalizer promotes it — see dummyCheckout.
    const failed = !!input.simulate_failure;
    const doc = await PaymentModel.create({
      payment_id: newPaymentId(),
      invoice_no: null,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: 'GIFT_CARD',
      pod_id: null,
      description: giftCardDescription(facts),
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: null,
      coupon_discount: 0,
      coins_redeemed: 0,
      status: failed ? 'FAILED' : 'PENDING',
      gateway: 'DUMMY',
      gateway_ref: failed ? null : `dummy_${Date.now()}`,
      paid_at: null,
      metadata: giftCardPaymentMetadata(input, facts),
    });
    // The order exists from checkout on, so a failed or abandoned payment is
    // still a row the buyer and the Loyalty team can see.
    await giftCardOrderService.createForPayment(doc, facts);

    if (failed) return toPub(doc);
    return settle(String(doc._id), 'Dummy Gateway', 'dummyGiftCardCheckout');
  },

  /** Step 1 of live gift card checkout: create a Razorpay order + a PENDING
   * GIFT_CARD payment. Verified via the shared verifyRazorpayPayment. The face
   * value is always at least the configured minimum, so no free path exists. */
  async createRazorpayGiftCardCheckout(input: any, userId: string) {
    const fs = await getFinanceSettings();
    const { keyId } = await getRazorpayKeys();
    const user = await UserModel.findById(userId);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });

    await giftcardService.assertPurchaseEnabled();
    const facts = await giftcardService.purchaseFacts(input);
    const quote = await giftCardQuote(facts);
    assertTotalAsShown(quote.total, input.expected_total);
    const payment_id = newPaymentId();
    const description = giftCardDescription(facts);

    const amountPaise = Math.round(quote.total * 100);
    const order = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt: payment_id,
      notes: { kind: 'gift_card', user_id: String(user._id) },
    });

    const doc = await PaymentModel.create({
      payment_id,
      invoice_no: null,
      user_id: user._id,
      ...buildBuyerFields(input, user),
      checkout_url: input.checkout_url,
      target_type: 'GIFT_CARD',
      pod_id: null,
      description,
      subtotal: quote.subtotal,
      platform_fee_pct: quote.platform_fee_pct,
      platform_fee_amount: quote.platform_fee_amount,
      gst_pct: quote.gst_pct,
      gst_amount: quote.gst_amount,
      total: quote.total,
      round_off: quote.round_off,
      currency_symbol: quote.currency_symbol,
      coupon_code: null,
      coupon_discount: 0,
      coins_redeemed: 0,
      status: 'PENDING',
      gateway: 'RAZORPAY',
      gateway_ref: order.id,
      paid_at: null,
      metadata: { ...giftCardPaymentMetadata(input, facts), razorpay_order_id: order.id },
    });
    await giftCardOrderService.createForPayment(doc, facts);

    return razorpaySheet({
      paymentDocId: String(doc._id),
      keyId,
      orderId: order.id,
      amountPaise,
      businessName: fs.business_name,
      description,
      input,
      currencySymbol: quote.currency_symbol,
      total: quote.total,
      free: false,
      payment: null,
    });
  },

  /**
   * Finance refunds a payment: it is marked refunded and what it still holds
   * goes back through Razorpay (payment.gatewayRefund) — sent before this call
   * answers, so Finance sees Razorpay's verdict on the row; a send that fails is
   * retried by the sweep. A payment with no Razorpay money records the refund
   * only (NOT_APPLICABLE).
   *
   * The mark and the queued refund are saved together: a payment marked refunded
   * with nothing queued could not be refunded again, and its payer never paid.
   *
   * The SUCCESS → REFUNDED move is ONE conditional write: it used to read the
   * status, decide, and save, so two submits of the same refund both passed
   * the check and the payer got two refund emails. Now only the request whose
   * write matches `status: 'SUCCESS'` proceeds; the other is told it lost. The
   * metadata stamps are dotted `$set`s so nothing else on the row is rewritten.
   */
  async refund(paymentDocId: string, reason?: string, actorId?: string) {
    const refunded = await withTransaction(async (session) => {
      const doc = await PaymentModel.findOneAndUpdate(
        { _id: paymentDocId, status: 'SUCCESS' },
        {
          $set: {
            status: 'REFUNDED',
            'metadata.refund_reason': reason || null,
            'metadata.refunded_at': new Date().toISOString(),
            'metadata.refunded_by': actorId ?? null,
          },
        },
        { new: true, session }
      );
      if (!doc) return null;
      // What a Backout or a rented item already returned stays returned; the rest goes back now.
      const returned = (Number(doc.metadata?.refunded_amount) || 0) + (await rentalRefundsOf(doc._id, session));
      const owed = round2(Math.max(0, doc.total - returned));
      const record = await queueGatewayRefund({
        payment: doc,
        amount: owed,
        key: `finance_refund:${String(doc._id)}`,
        source: 'FINANCE_REFUND',
        reason: reason || 'Refunded by Finance',
        initiatedBy: 'FINANCE',
        initiatorId: actorId ?? null,
        session,
      });
      return { doc, owed, record };
    });
    if (!refunded) {
      const current = await PaymentModel.findById(paymentDocId).select('status').lean();
      if (!current) throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
      if (current.status === 'REFUNDED') {
        throw new GraphQLError('This payment has already been refunded', {
          extensions: { code: 'CONFLICT' },
        });
      }
      throw new GraphQLError('Only SUCCESS payments can be refunded', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    const { doc, owed, record } = refunded;
    logs.server.info('payment', 'refund', {
      payment_id: doc.payment_id,
      actor_id: actorId ?? null,
      total: doc.total,
      msg: 'payment marked refunded by Finance',
    });
    await recordPaymentReversal(doc, { amount: owed, reason, actorId });
    if (record?.status === 'QUEUED') await processGatewayRefund(record._id);
    await mailRefund(doc, reason);
    return toPub((await PaymentModel.findById(doc._id)) ?? doc);
  },

  async invoicePdfBase64(paymentDocId: string, requesterId: string, isAdmin: boolean) {
    const doc = await PaymentModel.findById(paymentDocId);
    if (!doc) throw new GraphQLError('Payment not found', { extensions: { code: 'NOT_FOUND' } });
    if (!isAdmin && String(doc.user_id) !== String(requesterId))
      throw new GraphQLError('Not your invoice', { extensions: { code: 'FORBIDDEN' } });
    if (!doc.invoice_no) {
      throw new GraphQLError('No invoice generated for this payment', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    const pdf = await generateInvoicePdf(
      await invoiceDataForPayment(doc, {
        paymentMethod: doc.gateway || 'Gateway',
        currencySymbol: doc.currency_symbol,
      })
    );
    return pdf.toString('base64');
  },
};
