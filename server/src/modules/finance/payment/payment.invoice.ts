import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { addOnMoneyOf, RENTAL_INVOICE_SECTION, rentalInvoiceLines } from '@modules/venues/venueRental/rentalLines';
import { normalizeSeats } from '@modules/pods/pod/pod.seats';
import { idText } from '@modules/commerce/store/store.shared';
import type { InvoiceData, InvoiceLineItem, InvoiceSupplier, InvoiceTicketParts } from '@services/invoice/invoice.pdf';
import type { BookingTerms } from '@modules/finance/bookingTerms/bookingTerms.service';
import { grievanceService } from '@modules/content/grievance/grievance.service';
import { logs } from '@observability/log';
import { isTaxInvoice } from '@services/pdf/gst';
import {
  invoiceDeliveryLines,
  invoiceHsnCodes,
  invoiceNonTaxable,
  invoicePlaceOfSupply,
} from './payment.invoiceTax';
import {
  invoiceLinePhotos,
  lineOwnPhoto,
  NO_LINE_PHOTOS,
  paymentProductLines,
  type InvoiceLinePhotos,
} from './payment.invoicePhotos';
import type { IPayment } from './payment.model';
import { chargedRoundOff } from './payment.roundoff';
import { roundAmount as round2 } from '@utils/money';

/**
 * One payment, as an invoice.
 *
 * Its own module because three places need it now and each built its own copy
 * of the same twenty-line object: the receipt email, the re-download, and the
 * ticket PDF that carries the invoice as its second page. Three copies of an
 * invoice's contents is three chances for a customer's two documents to
 * disagree about what they paid.
 *
 * It imports nothing from payment.service, so ticket.service can reach it
 * without pulling the whole payment module in behind it.
 */

/** The bill-to address, as lines, from whichever billing block the payment has. */
export function billingAddressLines(b?: IPayment['billing']): string[] {
  if (!b) return [];
  const cityState = [b.city, b.state].filter(Boolean).join(', ');
  return [
    b.line1,
    [b.line2, b.landmark].filter(Boolean).join(', '),
    [cityState, b.pincode].filter(Boolean).join(' - '),
    b.country,
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);
}

/**
 * Invoice bill-to fields — prefers the billing snapshot, falls back to the flat
 * buyer identity for older payments without a billing block. Both the main
 * contact email and a differing billing email print on the invoice.
 */
export function invoiceBillTo(doc: IPayment) {
  const b = doc.billing;
  const billingEmail = b?.email && b.email !== doc.user_email ? b.email : undefined;
  return {
    customer_name: b?.name || doc.user_name,
    customer_email: doc.user_email,
    customer_billing_email: billingEmail,
    customer_phone: b?.phone || doc.user_phone || undefined,
    customer_gstin: b?.gstin || undefined,
    customer_address_lines: billingAddressLines(b),
  };
}

/** Seats the payment bought, frozen in its metadata when it was priced. */
const paidSeats = (meta: Record<string, unknown>) => normalizeSeats(Number(meta.seats ?? 1));

/**
 * What the booking's tickets actually sold for: every seat at list price, less
 * the Smart Incentive frozen on the payment. Older rows carry no `ticket_gross`,
 * so one seat's price times the seats stands in for it.
 */
function soldTicketGross(doc: IPayment, meta: Record<string, unknown>, seats: number): number {
  const frozen = Number(meta.ticket_gross ?? Number.NaN);
  const listGross = Number.isFinite(frozen) ? frozen : Number(meta.ticket_amount ?? 0) * seats;
  return round2(Math.max(0, listGross - (doc.smart_incentive_amount ?? 0)));
}

export function buildInvoiceItems(
  doc: IPayment,
  photos: InvoiceLinePhotos = NO_LINE_PHOTOS,
  hsnCodes: ReadonlyMap<string, string> = new Map()
): InvoiceLineItem[] {
  const meta: Record<string, unknown> = doc.metadata ?? {};
  // Rented items print beside the products: charged once, at full price.
  const productLines: Record<string, unknown>[] = [...paymentProductLines(doc), ...rentalInvoiceLines(doc.metadata)];
  // The app's product checkout and the shop's: neither has a ticket to name.
  const isProductPayment = meta.source === 'app_product_checkout' || meta.source === 'store_checkout';
  // `ticket_amount` is the price of ONE seat; the booking may hold several. The
  // split below weighs the ticket against the products, so comparing a unit
  // price with a product total handed the ticket too small a share of the bill.
  // The weight is the DISCOUNTED ticket money: the products were charged in full,
  // so weighing them against list-price tickets would understate their share.
  const seats = paidSeats(meta);
  const ticketGross = soldTicketGross(doc, meta, seats);
  const productGross = round2(
    productLines.reduce((sum, l) => sum + Number(l.gross || 0), 0)
  );
  const totalGross = round2(ticketGross + productGross);
  // The invoice has a QTY column and the pod line was always claiming 1, so a
  // four-seat booking read as one ticket at four times the price.
  const podLine = (amount: number, description: string): InvoiceLineItem => ({
    description,
    qty: seats,
    unit_price: round2(amount / seats),
    amount,
    image_url: photos.pod,
  });

  if (productLines.length === 0 || totalGross <= 0) {
    return [podLine(doc.subtotal, doc.description)];
  }

  // Proportional share of the net subtotal, largest-remainder-safe: the residual
  // line absorbs the rounding residue so the items sum to the subtotal exactly.
  const shareOf = (gross: number) => round2((doc.subtotal * gross) / totalGross);
  const items: InvoiceLineItem[] = productLines.map((l) => {
    const amount = shareOf(Number(l.gross || 0));
    const qty = Number(l.quantity) || 1;
    // Named explicitly as a string: a product line comes off `metadata`, which
    // is Mixed, so anything at all could be sitting in `name`.
    const name = typeof l.name === 'string' && l.name ? l.name : 'Product';
    const image_url = lineOwnPhoto(l) || photos.products.get(idText(l.product_id)) || undefined;
    // Rented items print in their own block: collected at the venue, deposit settled there.
    const section = l.section === RENTAL_INVOICE_SECTION ? RENTAL_INVOICE_SECTION : undefined;
    const hsn = hsnCodes.get(idText(l.product_id));
    return {
      description: name,
      qty,
      unit_price: round2(amount / qty),
      amount,
      image_url,
      ...(hsn ? { hsn } : {}),
      ...(section ? { section } : {}),
    };
  });
  const productsNet = round2(items.reduce((sum, it) => sum + it.amount, 0));
  const residualNet = round2(doc.subtotal - productsNet);

  // Product cart: the residual is the (net) delivery charge — omit it when there
  // was no shipping. Pod checkout: the residual is the event ticket.
  if (isProductPayment) {
    if (residualNet <= 0) return items;
    return [
      ...items,
      { description: 'Delivery charge', qty: 1, unit_price: residualNet, amount: residualNet },
    ];
  }
  return [podLine(residualNet, doc.description || 'Event ticket'), ...items];
}

/**
 * The sellers a pet-store order names, as each product page stated them when it
 * was bought: "name, address". The first part is the name the invoice sets large.
 */
function storeSellers(meta: Record<string, unknown>): InvoiceSupplier[] {
  const store = meta.store as { channel?: string } | undefined;
  if (store?.channel !== 'PET_STORE') return [];
  const lines = (meta.product_lines ?? []) as { seller?: unknown }[];
  const stated = lines.map((line) => (typeof line.seller === 'string' ? line.seller.trim() : ''));
  return [...new Set(stated)]
    .map((seller) => seller.replaceAll('\n', ',').split(',').map((part) => part.trim()).filter(Boolean))
    .filter((parts) => parts.length > 0)
    .map(([name, ...address]) => ({ label: 'Sold by', name, detail: address.join(', ') }));
}

/**
 * Who supplies what this payment bought: the pod's hosts, and each brand whose
 * products are on it. Read off the copy kept at checkout, so a reprint names
 * them as they stood; a payment from before that copy names nobody.
 */
export function invoiceSuppliers(doc: Pick<IPayment, 'metadata'>): InvoiceSupplier[] {
  const terms: Partial<BookingTerms> = doc.metadata?.booking_terms ?? {};
  const hosts = (terms.host_names ?? []).join(', ');
  const brands = (terms.suppliers ?? []).map((brand) => ({
    label: 'Products supplied by',
    name: brand.legal_name || brand.brand_name,
    detail: [brand.address, brand.gstin ? `GSTIN: ${brand.gstin}` : ''].filter(Boolean).join(' · '),
  }));
  return [...(hosts ? [{ label: 'Hosted by', name: hosts, detail: '' }] : []), ...brands, ...storeSellers(doc.metadata ?? {})];
}

/** The Grievance Officer in one line, blank until Legal names one. An invoice is never held up by it. */
async function grievanceContact(): Promise<string> {
  try {
    const officer = await grievanceService.officer();
    return officer.name ? [officer.name, officer.email, officer.phone].filter(Boolean).join(', ') : '';
  } catch (error) {
    logs.server.error('payment', 'invoiceGrievanceOfficer', { error });
    return '';
  }
}

/**
 * A pod's ticket price, taken apart the way the checkout showed it: what was
 * charged for the ticket, the GST inside it, and Duncit's platform fee on the
 * rest, at the rate frozen on the payment. Products and rented items on the same
 * bill carry their own commission, not this fee, so they are left out.
 */
export function invoiceTicketParts(doc: IPayment): InvoiceTicketParts | undefined {
  const pct = Number(doc.platform_fee_pct) || 0;
  if (doc.target_type !== 'POD' || pct <= 0) return undefined;
  const total = round2(doc.total - chargedRoundOff(doc) - addOnMoneyOf(doc.metadata));
  if (total <= 0) return undefined;
  const gstPct = Number(doc.gst_pct) || 0;
  const gst = round2((total * gstPct) / (100 + gstPct));
  const net = round2(total - gst);
  const platform_fee = round2((net * pct) / 100);
  return { total, pod_price: round2(net - platform_fee), platform_fee_pct: pct, platform_fee, gst };
}

/**
 * Everything the invoice renderer needs, from one payment.
 *
 * `paymentMethod` is passed in because the caller knows which gateway actually
 * took the money at the moment it did; a re-read later only has the stored
 * gateway name to go on.
 */
export async function invoiceDataForPayment(
  doc: IPayment,
  options: { paymentMethod: string; currencySymbol?: string }
): Promise<InvoiceData> {
  const [fs, photos, grievance_contact] = await Promise.all([
    getFinanceSettings(),
    invoiceLinePhotos(doc),
    grievanceContact(),
  ]);
  // Read off the payment, never the current switch: a bill charged no GST is a
  // plain invoice with no GSTIN, and one that was charged GST is a tax invoice
  // once the business has a GSTIN to put on it.
  const gstPct = Number(doc.gst_pct) || 0;
  const taxed = isTaxInvoice(gstPct, fs.business_gstin);
  const [place_of_supply, hsnCodes] = taxed
    ? await Promise.all([invoicePlaceOfSupply(doc), invoiceHsnCodes(doc)])
    : ['', new Map<string, string>()];
  return {
    invoice_no: doc.invoice_no ?? '',
    invoice_date: doc.paid_at ?? doc.created_at,
    ...invoiceBillTo(doc),
    // A buyer's GSTIN only means something on a bill that was charged tax; the
    // renderer also leaves it off anything that cannot be a tax invoice.
    ...(gstPct > 0 ? {} : { customer_gstin: undefined }),
    customer_state: doc.billing?.state || undefined,
    deliver_to_lines: invoiceDeliveryLines(doc),
    place_of_supply,
    non_taxable: invoiceNonTaxable(doc),
    business_name: fs.business_name,
    business_address: fs.business_address,
    business_gstin: taxed ? fs.business_gstin : '',
    suppliers: invoiceSuppliers(doc),
    grievance_contact,
    currency_symbol: options.currencySymbol ?? fs.currency_symbol,
    items: buildInvoiceItems(doc, photos, hsnCodes),
    subtotal: doc.subtotal,
    gst_amount: doc.gst_amount,
    gst_pct: doc.gst_pct,
    // Only the round-off that was actually charged: when coins cleared the whole
    // bill it was paid in coins, and the invoice's total is ₹0.
    round_off: chargedRoundOff(doc),
    total: doc.total,
    ticket_parts: invoiceTicketParts(doc),
    payment_id: doc.payment_id,
    payment_method: options.paymentMethod,
    // Both halves of the coin movement this order caused. Read off the payment
    // rather than recomputed: the rate can change after the fact, and an
    // invoice must keep saying what actually happened.
    coins_redeemed: doc.coins_redeemed ?? 0,
    coins_earned: doc.coins_earned ?? 0,
    // Frozen on the payment, never re-derived: the offer's % and what it took off.
    smart_incentive_pct: doc.smart_incentive_pct ?? 0,
    smart_incentive_amount: doc.smart_incentive_amount ?? 0,
    invoice_label: taxed ? fs.invoice_label : 'INVOICE',
    invoice_support_email: fs.invoice_support_email,
    invoice_support_phone: fs.invoice_support_phone,
    invoice_footer_note: fs.invoice_footer_note,
    invoice_terms: fs.invoice_terms,
    invoice_logo_url: fs.invoice_logo_url,
  };
}
