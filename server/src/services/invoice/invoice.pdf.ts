import PDFDocument from 'pdfkit';
import { appDate } from '@utils/app-time';
import { roundAmount as round2 } from '@utils/money';
import { PDF_PALETTE, loadPdfImage, pdfCurrencyNote } from '@services/pdf/document';
import { gstState, isTaxInvoice, pctLabel, plainTitle, stateLabel, taxSplit } from '@services/pdf/gst';
import {
  A4_PAGE,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNote,
  drawNoteBlock,
  drawParties,
  drawTable,
  drawTerms,
  drawTotals,
  ensureRoom,
  moneyFormat,
  sheetOf,
  supportLine,
  type CardLine,
  type Column,
  type Note,
  type Sheet,
  type TotalRow,
} from '@services/pdf/money-layout';
import { loadPdfThumbs } from '@services/pdf/thumbnail';

export interface InvoiceLineItem {
  description: string;
  qty: number;
  unit_price: number;
  amount: number;
  /** The pod's cover or the product's photo, drawn beside the line. Optional: an invoice with no photos keeps its plain table. */
  image_url?: string;
  /** The product's HSN code, printed on a tax invoice. */
  hsn?: string;
  /** RENTAL: a rented item, printed in its own block under the main table. Absent: the main table. */
  section?: 'RENTAL';
}

/** Loaded line photos, keyed by `image_url`. */
export type InvoicePhotos = ReadonlyMap<string, Buffer>;

/** Who supplies something on the bill, beside the company that issues it. */
export interface InvoiceSupplier {
  label: string;
  name: string;
  detail: string;
}

/** What a pod's ticket price is made of. Every part is inside `total`, never on top. */
export interface InvoiceTicketParts {
  total: number;
  pod_price: number;
  platform_fee_pct: number;
  platform_fee: number;
  gst: number;
}

export interface InvoiceData {
  invoice_no: string;
  invoice_date: Date;
  customer_name: string;
  customer_email: string;
  customer_phone?: string;
  // Billing email when it differs from the main contact email — both print.
  customer_billing_email?: string;
  // Buyer's billing GSTIN (B2B) + pre-composed address lines for the bill-to
  // block. Both optional — the block collapses to name + contact when absent.
  customer_gstin?: string;
  customer_address_lines?: string[];
  /** The buyer's state as stored; a tax invoice states it (rule 46, online services). */
  customer_state?: string;
  /** Where the goods went, when that is not the billing address. */
  deliver_to_lines?: string[];
  /** The state the supply is made in, as stored. Decides CGST + SGST or IGST. */
  place_of_supply?: string;
  /** Money inside `subtotal` that carries no tax, such as an untaxed refundable deposit. */
  non_taxable?: number;
  business_name: string;
  business_address: string;
  business_gstin: string;
  // The hosts and brands behind this bill. Optional: gift cards and older
  // payments have none, and nothing prints.
  suppliers?: InvoiceSupplier[];
  // The Grievance Officer in one line; blank prints only the helpline.
  grievance_contact?: string;
  currency_symbol: string;
  items: InvoiceLineItem[];
  subtotal: number;
  gst_amount: number;
  gst_pct: number;
  // What rounding the bill up to a whole rupee added to the charge. Its own row,
  // after the tax lines: it is not taxable value, and without it the rows above
  // would not add up to the total. Optional so older callers keep working; zero
  // prints nothing.
  round_off?: number;
  total: number;
  // Pod bookings only: the ticket price taken apart, printed under the total.
  ticket_parts?: InvoiceTicketParts;
  payment_id: string;
  payment_method: string;
  // Duncit Coins on this order. Both halves print: what the buyer spent comes
  // OFF the total (it is why Total Paid is lower than the line items), and what
  // they earned is a reward the invoice is the natural record of. Optional so
  // callers that predate coins keep working; zero prints nothing.
  coins_redeemed?: number;
  coins_earned?: number;
  // The member's Smart Incentive, frozen on the payment. The line items are
  // already priced net of it, so the row states why they sit below list price.
  // Optional like the coins; a zero amount prints nothing.
  smart_incentive_pct?: number;
  smart_incentive_amount?: number;
  // Dynamic branding pulled from Finance → Invoice Management. All optional so
  // older callers keep working; the generator renders only what is provided.
  invoice_label?: string;
  invoice_support_email?: string;
  invoice_support_phone?: string;
  invoice_footer_note?: string;
  invoice_terms?: string;
  invoice_logo_url?: string;
}

/** The issuing company and every supplier print at this one size: the law asks for the seller's name as large as the platform's. */
const ENTITY_NAME_SIZE = 16;

/** The invoice page. Exported so a combined document can add a page of the
 * right size before the invoice is drawn onto it. */
export const INVOICE_PAGE = A4_PAGE;

/** The logo fetch is asynchronous; resolve it before drawing. */
export const invoiceLogo = (url?: string) => loadPdfImage(url);

/** So are the line photos. */
export const invoicePhotos = (items: readonly InvoiceLineItem[]): Promise<InvoicePhotos> =>
  loadPdfThumbs(items.map((item) => item.image_url));

/** What is drawn: the data, whether it is a tax invoice, and the lines as that document prices them. */
interface Bill {
  data: InvoiceData;
  taxed: boolean;
  items: InvoiceLineItem[];
  subtotal: number;
  fmt: (n: number) => string;
}

/**
 * Lines with the charged tax back inside them, for a document that may not name
 * tax (no GSTIN): the prices then read as the buyer paid them and still add up.
 * The last line takes the rounding residue.
 */
function withTaxInside(items: InvoiceLineItem[], tax: number): InvoiceLineItem[] {
  const gross = items.reduce((sum, item) => sum + item.amount, 0);
  if (gross <= 0) return items;
  let left = tax;
  return items.map((item, index) => {
    const share = index === items.length - 1 ? round2(left) : round2((tax * item.amount) / gross);
    left -= share;
    const amount = round2(item.amount + share);
    return { ...item, amount, unit_price: round2(amount / item.qty) };
  });
}

function billOf(data: InvoiceData): Bill {
  const taxed = isTaxInvoice(data.gst_pct, data.business_gstin);
  const folded = !taxed && data.gst_pct > 0;
  return {
    data,
    taxed,
    items: folded ? withTaxInside(data.items, data.gst_amount) : data.items,
    subtotal: folded ? round2(data.subtotal + data.gst_amount) : data.subtotal,
    fmt: moneyFormat(data.currency_symbol),
  };
}

function metaRows({ data, taxed }: Bill): [string, string][] {
  const rows: [string, string][] = [
    ['Invoice No', data.invoice_no],
    ['Date', appDate(data.invoice_date)],
    ['Payment ID', data.payment_id],
  ];
  if (!taxed) return rows;
  const { place } = taxSplit({
    amount: data.gst_amount,
    pct: data.gst_pct,
    supplierGstin: data.business_gstin,
    placeOfSupply: data.place_of_supply,
  });
  if (place) rows.push(['Place of supply', stateLabel(place)]);
  rows.push(['Reverse charge', 'No']);
  return rows;
}

/** The suppliers' names under the company block. Returns the cursor below them. */
function drawSuppliers(sheet: Sheet, data: InvoiceData, top: number): number {
  let y = top;
  for (const supplier of data.suppliers ?? []) {
    y = drawNote(sheet, supplier.label, y + 4, { size: 8, bold: true, gap: 2 });
    y = drawNote(sheet, supplier.name, y, { size: ENTITY_NAME_SIZE, bold: true, color: PDF_PALETTE.ink, gap: 2 });
    if (supplier.detail) y = drawNote(sheet, supplier.detail, y, { gap: 2 });
  }
  return y;
}

/** Bill-To: name, contact, billing email, GSTIN, address, and on a tax invoice the state. */
function billToLines({ data, taxed }: Bill): CardLine[] {
  const contact = [data.customer_email, data.customer_phone].filter(Boolean).join('  ·  ');
  const address = (data.customer_address_lines ?? []).map((s) => s.trim());
  const state = taxed ? gstState(data.customer_state) : null;
  const deliverTo = (data.deliver_to_lines ?? []).join(', ');
  return [
    { text: contact },
    { text: data.customer_billing_email ? `Billing email: ${data.customer_billing_email}` : '' },
    { text: taxed && data.customer_gstin ? `GSTIN: ${data.customer_gstin}` : '', bold: true },
    ...address.map((text) => ({ text })),
    { text: state ? `State: ${stateLabel(state)}` : '' },
    { text: deliverTo ? `Delivery address: ${deliverTo}` : '' },
  ];
}

/** One table of lines. Any photo on the invoice gives both tables the thumbnail column. */
function drawLines(
  sheet: Sheet,
  bill: Bill,
  items: readonly InvoiceLineItem[],
  photos: InvoicePhotos,
  tone: 'solid' | 'soft',
  top: number
): number {
  const thumbs = bill.data.items.some((item) => item.image_url);
  const hsn = bill.taxed && bill.data.items.some((item) => item.hsn);
  const columns: Column[] = [
    { head: 'DESCRIPTION' },
    ...(hsn ? [{ head: 'HSN', width: 54 }] : []),
    { head: 'QTY', width: 32, align: 'right' },
    { head: 'PRICE', width: 82, align: 'right' },
    { head: 'AMOUNT', width: 90, align: 'right' },
  ];
  const rows = items.map((item) => ({
    cells: [
      item.description,
      ...(hsn ? [item.hsn ?? ''] : []),
      String(item.qty),
      bill.fmt(item.unit_price),
      bill.fmt(item.amount),
    ],
    thumb: thumbs
      ? { label: item.description, photo: item.image_url ? photos.get(item.image_url) : undefined }
      : undefined,
  }));
  return drawTable(sheet, { columns, rows, tone }, top);
}

/** Room the rented-items title, its head and first row need, so the title never sits alone at a page foot. */
const RENTAL_SECTION_MIN = 96;

/**
 * The rented-items block: a title, the same columns as the main table under a
 * soft outlined head, and the note that says where the items and their
 * deposits are handled. Returns the cursor below the note.
 */
function drawRentals(sheet: Sheet, bill: Bill, items: InvoiceLineItem[], photos: InvoicePhotos, top: number): number {
  const { doc, left, right } = sheet;
  const y = ensureRoom(sheet, top, RENTAL_SECTION_MIN);
  doc.fillColor(PDF_PALETTE.accent).font('Helvetica-Bold').fontSize(8.5).text('RENTED ITEMS', left, y);
  doc
    .fillColor(PDF_PALETTE.muted)
    .font('Helvetica')
    .text('Collected at the venue', left, y, { width: right - left, align: 'right' });
  const end = drawLines(sheet, bill, items, photos, 'soft', y + 18);
  return drawNote(
    sheet,
    'Collect these items at the venue. The venue hands the refundable deposit back when the item is returned; it is not refunded online.',
    end + 2,
    { size: 8.5 }
  );
}

/** The Smart Incentive's totals row, or null when the payment had none. */
function smartIncentiveRow({ data, fmt }: Bill): TotalRow | null {
  const amount = Math.max(0, Number(data.smart_incentive_amount) || 0);
  if (amount <= 0) return null;
  const pct = Number(data.smart_incentive_pct) || 0;
  return { label: `Smart Incentive (${pct}% off)`, value: `- ${fmt(amount)}` };
}

/** Taxable value and the tax lines on a tax invoice; a plain subtotal on anything else. */
function subtotalRows({ data, taxed, subtotal, fmt }: Bill): TotalRow[] {
  if (!taxed) return [{ label: 'Subtotal', value: fmt(subtotal) }];
  const untaxed = Math.max(0, Number(data.non_taxable) || 0);
  const { lines } = taxSplit({
    amount: data.gst_amount,
    pct: data.gst_pct,
    supplierGstin: data.business_gstin,
    placeOfSupply: data.place_of_supply,
  });
  return [
    // Left as it is without a deposit, so a missing subtotal fails loudly instead of printing NaN.
    { label: 'Taxable value', value: fmt(untaxed > 0 ? round2(subtotal - untaxed) : subtotal) },
    ...(untaxed > 0 ? [{ label: 'Not taxed (refundable deposit)', value: fmt(untaxed) }] : []),
    ...lines.map((tax) => ({ label: tax.label, value: fmt(tax.amount) })),
  ];
}

function totalRows(bill: Bill): TotalRow[] {
  const { data, fmt } = bill;
  // Above the tax lines on purpose: the Smart Incentive came off the ticket price
  // before GST was worked out, so the block reads discount → taxable → GST → paid.
  const incentive = smartIncentiveRow(bill);
  // After the taxes, before the total: taxable + GST + round off = total paid.
  const roundOff = Math.max(0, Number(data.round_off) || 0);
  return [
    ...(incentive ? [incentive] : []),
    ...subtotalRows(bill),
    ...(roundOff > 0 ? [{ label: 'Round off', value: `+ ${fmt(roundOff)}` }] : []),
    // The figure the reader is looking for sits on its own soft band.
    { label: 'Total Paid', value: fmt(data.total), strong: true },
  ];
}

/** What the ticket price includes, under the paid total so nobody reads the platform fee as an extra charge. */
function drawTicketParts(sheet: Sheet, { data, taxed, fmt }: Bill, top: number): number {
  const parts = data.ticket_parts;
  // A plain invoice cannot take tax out of a price, so the split is left off it.
  if (!parts || (!taxed && data.gst_pct > 0)) return top;
  const y = drawNote(sheet, `Your ticket price of ${fmt(parts.total)} includes`, ensureRoom(sheet, top + 8, 80), {
    size: 9.5,
    bold: true,
    color: PDF_PALETTE.ink,
    align: 'right',
  });
  return drawTotals(
    sheet,
    [
      { label: 'Pod price', value: fmt(parts.pod_price) },
      { label: `Platform fee (${parts.platform_fee_pct}%)`, value: fmt(parts.platform_fee) },
      ...(taxed ? [{ label: `GST (${pctLabel(data.gst_pct)})`, value: fmt(parts.gst) }] : []),
    ],
    y
  );
}

/**
 * Duncit Coins, below the paid total on purpose: coins are not money the tax
 * lines describe. The redeemed row explains a total smaller than the items, and
 * the earned row records a reward that otherwise lives only in the app.
 */
function drawCoins(sheet: Sheet, data: InvoiceData, top: number): number {
  const spent = Math.max(0, Math.floor(Number(data.coins_redeemed) || 0));
  const earned = Math.max(0, Math.floor(Number(data.coins_earned) || 0));
  const rows = [
    ...(spent > 0 ? [{ label: 'Duncit Coins used', value: `- ${spent}` }] : []),
    ...(earned > 0 ? [{ label: 'Duncit Coins earned', value: `+ ${earned}` }] : []),
  ];
  return rows.length > 0 ? drawTotals(sheet, rows, top + 2) : top;
}

/** Currency note, payment method, support contacts, terms and the closing line. */
function drawClosing(sheet: Sheet, { data }: Bill, top: number): void {
  const currencyNote = pdfCurrencyNote(data.currency_symbol);
  const support = supportLine(data.invoice_support_email, data.invoice_support_phone);
  const officer = data.grievance_contact ? `Grievance Officer: ${data.grievance_contact}   ·   ` : '';
  const notes: Note[] = [
    ...(data.gst_pct <= 0 ? [{ text: 'No GST charged on this bill' }] : []),
    ...(currencyNote ? [{ text: currencyNote, style: { bold: true, color: PDF_PALETTE.ink } }] : []),
    { text: `Payment method: ${data.payment_method}` },
    ...(support ? [{ text: support }] : []),
    { text: `${officer}National Consumer Helpline: 1915` },
  ];
  const y = drawTerms(sheet, data.invoice_terms, drawNoteBlock(sheet, notes, top));
  drawNote(
    sheet,
    data.invoice_footer_note || 'This is a computer-generated invoice and does not require a signature.',
    y + 10,
    { size: 8, align: 'center' }
  );
}

/**
 * Draw the invoice onto the CURRENT page of a document.
 *
 * Split out from the single-file export so an event ticket can carry this
 * exact invoice as its second page. One renderer, so the emailed invoice and
 * the one stapled to a ticket can never say different things. The document
 * must buffer its pages (INVOICE_PAGE does) for the page footers.
 */
export function drawInvoice(
  doc: PDFKit.PDFDocument,
  data: InvoiceData,
  logo: Buffer | null,
  photos: InvoicePhotos = new Map()
): void {
  const range = doc.bufferedPageRange();
  const from = range.count - 1;
  const sheet = sheetOf(doc);
  const bill = billOf(data);
  const label = data.invoice_label || (bill.taxed ? 'TAX INVOICE' : 'INVOICE');
  const top = drawBand(sheet, { title: bill.taxed ? label : plainTitle(label), brandName: data.business_name, logo });
  let y = drawParties(
    sheet,
    {
      label: 'FROM',
      name: data.business_name,
      nameSize: ENTITY_NAME_SIZE,
      lines: [data.business_address, bill.taxed ? `GSTIN: ${data.business_gstin}` : ''],
    },
    metaRows(bill),
    top
  );
  y = drawSuppliers(sheet, data, y);
  y = drawCard(sheet, { label: 'BILL TO', name: data.customer_name, lines: billToLines(bill) }, y + 12);

  // Rented items get their own block under the main table: the same columns,
  // so the amounts still line up with the totals, but drawn apart because they
  // are collected at the venue and their deposit is settled there.
  const mainItems = bill.items.filter((item) => item.section !== 'RENTAL');
  const rentalItems = bill.items.filter((item) => item.section === 'RENTAL');
  y = drawLines(sheet, bill, mainItems, photos, 'solid', y + 16);
  if (rentalItems.length > 0) y = drawRentals(sheet, bill, rentalItems, photos, y + 14);

  y = drawTotals(sheet, totalRows(bill), y + 10);
  y = drawTicketParts(sheet, bill, y);
  y = drawCoins(sheet, data, y);
  drawClosing(sheet, bill, y + 16);
  drawDocFooters(sheet, `${data.business_name} · ${data.invoice_no}`, { from });
}

/** Renders a standalone invoice PDF. */
export async function generateInvoicePdf(data: InvoiceData): Promise<Buffer> {
  const [logo, photos] = await Promise.all([invoiceLogo(data.invoice_logo_url), invoicePhotos(data.items)]);
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument(INVOICE_PAGE);
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      drawInvoice(doc, data, logo, photos);
      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}
