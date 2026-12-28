import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { appDate } from '@utils/app-time';
import { PDF_PALETTE, pdfCurrency, pdfCurrencyNote, pdfRowHeight } from '@services/pdf/document';
import { drawPdfThumb, loadPdfThumbs, PDF_THUMB_GAP, PDF_THUMB_SIZE } from '@services/pdf/thumbnail';

export interface InvoiceLineItem {
  description: string;
  qty: number;
  unit_price: number;
  amount: number;
  /** The pod's cover or the product's photo, drawn beside the line. Optional: an invoice with no photos keeps its plain table. */
  image_url?: string;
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

// Duncit brand palette — kept in lock-step with the ticket PDF + app theme.
const ACCENT = '#F82D2F';
const ACCENT_SOFT = '#fff1f1';
const INK = '#111827';
const MUTED = '#6b7280';
const LINE = '#e5e7eb';
/** Every other row of the rented-items block: a warm tint, so the block reads apart from the main table. */
const RENTAL_STRIPE = '#fff7f7';
// Inner padding of a table cell, and where the money column (and the totals
// under it) starts.
const CELL_PAD = 8;
const VALUE_X = 456;
const DESC_WIDTH = 252;
/** Below this a row would run off the page, so the table continues on a new one. */
const PAGE_BOTTOM = 790;
/** Room the totals, the coins and the footer need below the last item. */
const TOTALS_HEIGHT = 250;
/** And the block that takes the ticket price apart, when the bill has one. */
const TICKET_PARTS_HEIGHT = 90;

// Bundled white brand mark embedded on the header band (loaded once).
const BRAND_MARK_PATH = path.resolve(__dirname, '../_assets/duncit-mark-white.png');
const BRAND_MARK: Buffer | null = (() => {
  try {
    return fs.readFileSync(BRAND_MARK_PATH);
  } catch {
    return null;
  }
})();

/** Best-effort fetch of a remote logo into a Buffer pdfkit can embed. Returns
 * null when no URL is set or the fetch/format fails — the wordmark is used then. */
async function loadLogo(url?: string): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** The issuing company and every supplier print at this one size: the law asks for the seller's name as large as the platform's. */
const ENTITY_NAME_SIZE = 16;

/** The suppliers' names under the company block. Returns the cursor below them. */
function drawSuppliers(doc: PDFKit.PDFDocument, data: InvoiceData, L: number, R: number, top: number): number {
  let y = top;
  for (const supplier of data.suppliers ?? []) {
    doc.fillColor(MUTED).fontSize(9).font('Helvetica').text(supplier.label, L, y);
    doc.fillColor(INK).fontSize(ENTITY_NAME_SIZE).font('Helvetica-Bold').text(supplier.name, L, doc.y + 1, { width: R - L });
    if (supplier.detail) doc.fillColor(MUTED).fontSize(9).font('Helvetica').text(supplier.detail, L, doc.y + 1, { width: R - L });
    y = doc.y + 8;
  }
  return y;
}

/** Bill-To card (name · GSTIN · contact + billing email · address) drawn at `y`.
 * Returns the card height so the caller can advance its cursor. */
function drawBillToCard(doc: PDFKit.PDFDocument, data: InvoiceData, L: number, R: number, y: number): number {
  const contact = [data.customer_email, data.customer_phone].filter(Boolean).join('  ·  ');
  const addressLines = (data.customer_address_lines ?? []).map((s) => s.trim()).filter(Boolean);
  const billingEmailRow = data.customer_billing_email ? 1 : 0;
  // Height grows with the optional GSTIN + billing email + address lines.
  const extraRows = (data.customer_gstin ? 1 : 0) + billingEmailRow + addressLines.length;
  const cardH = 52 + extraRows * 13;
  doc.roundedRect(L, y, R - L, cardH, 10).fill(ACCENT_SOFT);
  doc.fillColor(ACCENT).fontSize(8.5).font('Helvetica-Bold').text('BILL TO', L + 14, y + 12);
  doc.fillColor(INK).fontSize(11).font('Helvetica-Bold').text(data.customer_name, L + 14, y + 24);
  let by = y + 40;
  doc.fillColor(MUTED).fontSize(9).font('Helvetica');
  if (contact) {
    doc.text(contact, L + 14, by, { width: R - L - 28 });
    by += 13;
  }
  if (data.customer_billing_email) {
    doc.text(`Billing email: ${data.customer_billing_email}`, L + 14, by, { width: R - L - 28 });
    by += 13;
  }
  if (data.customer_gstin) {
    doc.fillColor(INK).fontSize(9).font('Helvetica-Bold').text(`GSTIN: ${data.customer_gstin}`, L + 14, by);
    doc.fillColor(MUTED).font('Helvetica');
    by += 13;
  }
  for (const line of addressLines) {
    doc.text(line, L + 14, by, { width: R - L - 28 });
    by += 13;
  }
  return cardH;
}

/** The Smart Incentive's totals row, or null when the payment had none. */
function smartIncentiveRow(
  data: InvoiceData,
  fmt: (n: number) => string
): { label: string; value: string } | null {
  const amount = Math.max(0, Number(data.smart_incentive_amount) || 0);
  if (amount <= 0) return null;
  const pct = Number(data.smart_incentive_pct) || 0;
  return { label: `Smart Incentive (${pct}% off)`, value: `- ${fmt(amount)}` };
}

/** The brand header band across the top of the page: logo mark, business name and the invoice label. */
function drawBrandHeader(doc: PDFKit.PDFDocument, data: InvoiceData, logo: Buffer | null, L: number, R: number): void {
  doc.rect(0, 0, doc.page.width, 96).fill(ACCENT);
  let brandX = L;
  // Prefer the admin-configured logo; otherwise fall back to the bundled
  // white brand mark so the invoice always carries the Duncit logo.
  const headerLogo = logo ?? BRAND_MARK;
  if (headerLogo) {
    try {
      doc.image(headerLogo, L, 26, { fit: [44, 44], valign: 'center' });
      brandX = L + 54;
    } catch {
      brandX = L;
    }
  }
  doc.fillColor('#ffffff').fontSize(ENTITY_NAME_SIZE).font('Helvetica-Bold').text(data.business_name, brandX, 40);
  doc
    .fillColor('#ffffff')
    .fontSize(20)
    .font('Helvetica-Bold')
    .text(data.invoice_label || 'TAX INVOICE', L, 36, { width: R - L, align: 'right' });
}

/** The invoice page. Exported so a combined document can add a page of the
 * right size before the invoice is drawn onto it. */
export const INVOICE_PAGE = { size: 'A4' as const, margin: 0 };

/** The logo fetch is asynchronous; resolve it before drawing. */
export const invoiceLogo = (url?: string) => loadLogo(url);

/** So are the line photos. */
export const invoicePhotos = (items: readonly InvoiceLineItem[]): Promise<InvoicePhotos> =>
  loadPdfThumbs(items.map((item) => item.image_url));

/**
 * Draw the invoice onto the CURRENT page of a document.
 *
 * Split out from the single-file export so an event ticket can carry this
 * exact invoice as its second page. One renderer, so the emailed invoice and
 * the one stapled to a ticket can never say different things.
 */
export function drawInvoice(
 doc: PDFKit.PDFDocument,
 data: InvoiceData,
 logo: Buffer | null,
 photos: InvoicePhotos = new Map()
): void {
  const W = doc.page.width;
  const L = 48; // left margin
  const R = W - 48; // right edge
  // Helvetica has no ₹ glyph (it printed as a stray "¹"); pdfCurrency swaps
  // it for the ISO code, and the note under the totals says so in words.
  const cur = pdfCurrency(data.currency_symbol);
  const fmt = (n: number) => `${cur}${n.toFixed(2)}`;

  drawBrandHeader(doc, data, logo, L, R);

  // ---- Business + invoice meta row ----
  let y = 116;
  doc.fillColor(INK).fontSize(11).font('Helvetica-Bold').text(data.business_name, L, y);
  doc.fillColor(MUTED).fontSize(9).font('Helvetica');
  if (data.business_address) doc.text(data.business_address, L, doc.y + 2, { width: 260 });
  if (data.business_gstin) doc.text(`GSTIN: ${data.business_gstin}`, L, doc.y + 2);

  doc
    .fillColor(MUTED)
    .fontSize(9)
    .font('Helvetica')
    .text(`Invoice No`, 360, y, { width: R - 360, align: 'right' });
  doc.fillColor(INK).fontSize(11).font('Helvetica-Bold').text(data.invoice_no, 360, doc.y, { width: R - 360, align: 'right' });
  doc
    .fillColor(MUTED)
    .fontSize(9)
    .font('Helvetica')
    .text(`Date: ${appDate(data.invoice_date)}`, 360, doc.y + 4, { width: R - 360, align: 'right' })
    .text(`Payment ID: ${data.payment_id}`, 360, doc.y + 2, { width: R - 360, align: 'right' });

  // ---- Bill To card (name · GSTIN · contact + billing email · address) ----
  y = drawSuppliers(doc, data, L, R, Math.max(doc.y, y + 64) + 14);
  const cardH = drawBillToCard(doc, data, L, R, y);

  // ---- Items table ----
  // Rented items get their own block under the main table: the same columns,
  // so the amounts still line up with the totals, but drawn apart because they
  // are collected at the venue and their deposit is settled there.
  const thumbs = data.items.some((it) => it.image_url);
  const mainItems = data.items.filter((it) => it.section !== 'RENTAL');
  const rentalItems = data.items.filter((it) => it.section === 'RENTAL');
  y = drawItemsTable(doc, { items: mainItems, photos, fmt, L, R, thumbs, tone: 'main' }, y + cardH + 22);
  if (rentalItems.length > 0) {
    y = drawRentalSection(doc, { items: rentalItems, photos, fmt, L, R, thumbs, tone: 'rental' }, y + 14);
  }

  // ---- Totals ----
  // The totals, the coins and the footer stay together on one page.
  const parts = data.ticket_parts;
  if (y > PAGE_BOTTOM - TOTALS_HEIGHT - (parts ? TICKET_PARTS_HEIGHT : 0)) {
    doc.addPage(INVOICE_PAGE);
    y = L;
  }
  y += 10;
  const totalsRow = (label: string, value: string, bold = false) => {
    // The label box starts at the left margin but still ends at 450, right
    // aligned, so short labels sit where they always did and a long one fits on
    // one line instead of wrapping into the next.
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 12 : 10)
      .fillColor(bold ? INK : MUTED)
      .text(label, L, y, { width: 450 - L, align: 'right' })
      .fillColor(bold ? ACCENT : INK)
      // Same right edge as the AMOUNT column, so totals line up under it.
      .text(value, VALUE_X, y, { width: R - CELL_PAD - VALUE_X, align: 'right' });
    y += bold ? 22 : 17;
  };
  // Above the tax lines on purpose: the Smart Incentive came off the ticket price
  // before GST was worked out, so the block reads discount → taxable → GST → paid.
  const incentiveRow = smartIncentiveRow(data, fmt);
  if (incentiveRow) totalsRow(incentiveRow.label, incentiveRow.value);
  // A bill charged no GST (Duncit not GST-registered) has no tax lines to show.
  if (data.gst_pct > 0) {
    totalsRow('Taxable value', fmt(data.subtotal));
    totalsRow(`GST (${data.gst_pct}%)`, fmt(data.gst_amount));
  } else {
    totalsRow('Subtotal', fmt(data.subtotal));
  }
  // After the taxes, before the total: taxable + GST + round off = total paid.
  const roundOff = Math.max(0, Number(data.round_off) || 0);
  if (roundOff > 0) totalsRow('Round off', `+ ${fmt(roundOff)}`);
  if (data.gst_pct <= 0) totalsRow('No GST charged on this bill', fmt(0));
  doc.moveTo(300, y).lineTo(R, y).strokeColor('#cbd5e1').stroke();
  y += 8;
  // The figure the reader is looking for sits on its own soft band.
  doc.roundedRect(300, y - 6, R - 300, 28, 8).fill(ACCENT_SOFT);
  totalsRow('Total Paid', fmt(data.total), true);
  y += 6;

  // ---- What the ticket price includes ----
  // Under the paid total, so nobody reads the platform fee as an extra charge.
  if (parts) {
    doc.fillColor(INK).fontSize(9.5).font('Helvetica-Bold');
    doc.text(`Your ticket price of ${fmt(parts.total)} includes`, L, y, { width: R - CELL_PAD - L, align: 'right' });
    y += 16;
    totalsRow('Pod price', fmt(parts.pod_price));
    totalsRow(`Platform fee (${parts.platform_fee_pct}%)`, fmt(parts.platform_fee));
    if (data.gst_pct > 0) totalsRow(`GST (${data.gst_pct}%)`, fmt(parts.gst));
    y += 4;
  }

  // ---- Duncit Coins ----
  // Below the paid total on purpose: coins are not money the tax lines
  // describe. The redeemed row explains a total smaller than the items, and
  // the earned row records a reward that otherwise lives only in the app.
  const coinsSpent = Math.max(0, Math.floor(Number(data.coins_redeemed) || 0));
  const coinsEarned = Math.max(0, Math.floor(Number(data.coins_earned) || 0));
  if (coinsSpent > 0 || coinsEarned > 0) {
    y += 2;
    if (coinsSpent > 0) totalsRow('Duncit Coins used', `- ${coinsSpent}`);
    if (coinsEarned > 0) totalsRow('Duncit Coins earned', `+ ${coinsEarned}`);
  }

  drawFooter(doc, data, L, R, y + 18);
}

/**
 * The line items: a header band, then one row per item. Returns the cursor
 * below the last row.
 *
 * Every column keeps CELL_PAD inside the header band on both sides — AMOUNT
 * used to end flush on the band's right edge and read as clipped. Each row is
 * as tall as its tallest cell, so a description that wraps pushes the divider
 * and the next row down instead of running into them.
 *
 * When any line has a photo, every line gets a thumbnail (an initial tile for
 * the ones without), the row grows to fit it and the text is centred on it.
 * Every other row is tinted, and a long cart continues on a new page under the
 * table's own head.
 */
interface ItemsTable {
  items: readonly InvoiceLineItem[];
  photos: InvoicePhotos;
  fmt: (n: number) => string;
  L: number;
  R: number;
  /** Whether ANY line on the invoice has a photo: both tables then share the thumbnail column. */
  thumbs: boolean;
  /** main: the accent header band. rental: the soft, outlined band of the rented-items block. */
  tone: 'main' | 'rental';
}

function itemColumns(t: ItemsTable) {
  const shift = t.thumbs ? PDF_THUMB_SIZE + PDF_THUMB_GAP : 0;
  return {
    shift,
    desc: { x: t.L + CELL_PAD + shift, w: DESC_WIDTH - shift },
    qty: { x: 312, w: 40 },
    price: { x: 360, w: 88 },
    amount: { x: VALUE_X, w: t.R - CELL_PAD - VALUE_X },
  };
}

function drawItemsHead(doc: PDFKit.PDFDocument, t: ItemsTable, y: number): number {
  const cols = itemColumns(t);
  if (t.tone === 'rental') {
    doc.roundedRect(t.L, y - 6, t.R - t.L, 24, 6).fillAndStroke(ACCENT_SOFT, ACCENT);
    doc.fillColor(ACCENT).fontSize(9.5).font('Helvetica-Bold');
  } else {
    doc.roundedRect(t.L, y - 6, t.R - t.L, 24, 6).fill(ACCENT);
    doc.fillColor('#ffffff').fontSize(9.5).font('Helvetica-Bold');
  }
  doc
    .text('DESCRIPTION', t.L + CELL_PAD, y, { width: DESC_WIDTH })
    .text('QTY', cols.qty.x, y, { width: cols.qty.w, align: 'right' })
    .text('PRICE', cols.price.x, y, { width: cols.price.w, align: 'right' })
    .text('AMOUNT', cols.amount.x, y, { width: cols.amount.w, align: 'right' });
  return y + 26;
}

function drawItemsTable(doc: PDFKit.PDFDocument, t: ItemsTable, top: number): number {
  const cols = itemColumns(t);
  let y = drawItemsHead(doc, t, top);
  t.items.forEach((it, index) => {
    const cells = [
      { text: it.description, ...cols.desc, align: 'left' as const },
      { text: String(it.qty), ...cols.qty, align: 'right' as const },
      { text: t.fmt(it.unit_price), ...cols.price, align: 'right' as const },
      { text: t.fmt(it.amount), ...cols.amount, align: 'right' as const },
    ];
    doc.fontSize(10).font('Helvetica');
    const textH = pdfRowHeight(doc, cells.map((cell) => ({ text: cell.text, width: cell.w })));
    const rowH = cols.shift ? Math.max(textH, PDF_THUMB_SIZE) : textH;
    if (y + rowH > PAGE_BOTTOM) {
      doc.addPage(INVOICE_PAGE);
      y = drawItemsHead(doc, t, t.L + 6);
    }
    if (index % 2 === 1) doc.rect(t.L, y - 2, t.R - t.L, rowH + 8).fill(t.tone === 'rental' ? RENTAL_STRIPE : PDF_PALETTE.stripe);
    if (cols.shift) {
      const photo = it.image_url ? t.photos.get(it.image_url) : undefined;
      drawPdfThumb(doc, photo, it.description, t.L + CELL_PAD, y + (rowH - PDF_THUMB_SIZE) / 2);
    }
    const textY = y + (rowH - textH) / 2;
    doc.fillColor(INK).fontSize(10).font('Helvetica');
    for (const cell of cells) doc.text(cell.text, cell.x, textY, { width: cell.w, align: cell.align });
    y += rowH + 8;
    doc.moveTo(t.L, y - 2).lineTo(t.R, y - 2).lineWidth(1).strokeColor(LINE).stroke();
  });
  return y;
}

/** Room the rented-items title, its head and first row need, so the title never sits alone at a page foot. */
const RENTAL_SECTION_MIN = 96;

/**
 * The rented-items block: a title, the same columns as the main table under a
 * soft outlined head, and the note that says where the items and their
 * deposits are handled. Returns the cursor below the note.
 */
function drawRentalSection(doc: PDFKit.PDFDocument, t: ItemsTable, top: number): number {
  let y = top;
  if (y + RENTAL_SECTION_MIN > PAGE_BOTTOM) {
    doc.addPage(INVOICE_PAGE);
    y = t.L;
  }
  doc.fillColor(ACCENT).fontSize(8.5).font('Helvetica-Bold').text('RENTED ITEMS', t.L, y);
  doc
    .fillColor(MUTED)
    .fontSize(8.5)
    .font('Helvetica')
    .text('Collected at the venue', t.L, y, { width: t.R - t.L, align: 'right' });
  y = drawItemsTable(doc, t, y + 20);
  doc
    .fillColor(MUTED)
    .fontSize(8.5)
    .font('Helvetica')
    .text(
      'Collect these items at the venue. The venue hands the refundable deposit back when the item is returned; it is not refunded online.',
      t.L,
      y + 2,
      { width: t.R - t.L }
    );
  return doc.y + 4;
}

/** Currency note, payment method, support contacts, terms and the closing line. */
function drawFooter(doc: PDFKit.PDFDocument, data: InvoiceData, L: number, R: number, top: number): void {
  let y = top;
  const currencyNote = pdfCurrencyNote(data.currency_symbol);
  if (currencyNote) {
    doc.fillColor(INK).fontSize(9).font('Helvetica-Bold').text(currencyNote, L, y);
    y = doc.y + 4;
  }
  doc.fillColor(MUTED).fontSize(9).font('Helvetica').text(`Payment method: ${data.payment_method}`, L, y);
  const support = [
    data.invoice_support_email ? `Email: ${data.invoice_support_email}` : '',
    data.invoice_support_phone ? `Phone: ${data.invoice_support_phone}` : '',
  ]
    .filter(Boolean)
    .join('   ·   ');
  if (support) doc.fillColor(MUTED).fontSize(9).text(support, L, doc.y + 4);
  const officer = data.grievance_contact ? `Grievance Officer: ${data.grievance_contact}   ·   ` : '';
  doc.fillColor(MUTED).fontSize(9).text(`${officer}National Consumer Helpline: 1915`, L, doc.y + 4, { width: R - L });
  if (data.invoice_terms) {
    doc.fillColor(INK).fontSize(8.5).font('Helvetica-Bold').text('Terms', L, doc.y + 12);
    doc.fillColor(MUTED).fontSize(8).font('Helvetica').text(data.invoice_terms, L, doc.y + 2, { width: R - L });
  }
  doc
    .fontSize(8)
    .fillColor('#9ca3af')
    .text(
      data.invoice_footer_note || 'This is a computer-generated invoice and does not require a signature.',
      L,
      doc.y + 14,
      { align: 'center', width: R - L }
    );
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
