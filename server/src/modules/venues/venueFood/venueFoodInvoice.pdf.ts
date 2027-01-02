import { PDF_PALETTE, pdfCurrencyNote, renderPdf } from '@services/pdf/document';
import { gstinState, hasGstin, intraStateLines, isTaxInvoice, stateLabel } from '@services/pdf/gst';
import {
  A4_PAGE,
  WORDMARK_RED,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNoteBlock,
  drawParties,
  drawTable,
  drawTotals,
  moneyFormat,
  sheetOf,
  type Note,
  type Sheet,
  type TotalRow,
} from '@services/pdf/money-layout';
import { loadPdfThumbs } from '@services/pdf/thumbnail';
import { appDateTime } from '@utils/app-time';

/**
 * The invoice for a venue food order.
 *
 * It is the VENUE's bill, not Duncit's: the guest paid the venue's own account,
 * so the venue's name, address and GST number head the page and Duncit appears
 * only as the place the order was made. With the venue's GSTIN and a GST percent
 * on the order it is a TAX INVOICE with the taxable value and the CGST / SGST
 * halves (a restaurant's place of supply is the restaurant, so never IGST).
 * Without a GSTIN it is a plain invoice that names no tax.
 */
export interface FoodInvoiceLine {
  name: string;
  quantity: number;
  unit: number;
  total: number;
  /** The dish's menu photo, drawn beside it. Optional: a bill with no photos keeps its plain table. */
  image_url?: string;
}

export interface FoodInvoiceData {
  invoice_no: string;
  issued_at: Date;
  venue_name: string;
  venue_address: string;
  venue_gstin: string;
  /** The venue's GST registration when ordered; COMPOSITION makes the document a bill of supply. */
  venue_tax_registration?: string;
  /** The venue's FSSAI licence number as it was when the order was placed; blank prints nothing. */
  venue_fssai?: string;
  customer_name: string;
  customer_phone: string;
  table_label: string;
  currency_symbol: string;
  lines: FoodInvoiceLine[];
  subtotal: number;
  discount_pct: number;
  discount: number;
  coupon_code: string;
  coupon_discount: number;
  /** How the GST met the price, and at what percent; 0 prints no GST lines. */
  tax_mode: 'INCLUSIVE' | 'EXCLUSIVE';
  gst_pct: number;
  /** The value the GST is charged on, and its two halves (they add up to the tax exactly). */
  taxable: number;
  cgst: number;
  sgst: number;
  total: number;
  payment_reference: string;
  /** Printed under the total when the money has gone, or is going, back. */
  refund_note: string;
}

/** A composition taxpayer issues a bill of supply, not an invoice (CGST Act s.31(3)(c)). */
const isBillOfSupply = (data: Pick<FoodInvoiceData, 'venue_tax_registration' | 'gst_pct'>) =>
  data.venue_tax_registration === 'COMPOSITION' && data.gst_pct <= 0;

/** A TAX INVOICE needs both a GST number and a GST charged; anything less is a plain invoice. */
export const invoiceTitle = (data: Pick<FoodInvoiceData, 'venue_gstin' | 'gst_pct' | 'venue_tax_registration'>) => {
  if (isBillOfSupply(data)) return 'BILL OF SUPPLY';
  return isTaxInvoice(data.gst_pct, data.venue_gstin) ? 'TAX INVOICE' : 'INVOICE';
};

/** The line under the totals that says how the prices meet the GST. */
export const taxNote = (data: Pick<FoodInvoiceData, 'tax_mode' | 'gst_pct' | 'venue_tax_registration'>) => {
  // The wording CGST Rules, rule 5(1)(f) puts on a composition taxpayer's bill.
  if (isBillOfSupply(data)) return 'Composition taxable person, not eligible to collect tax on supplies.';
  if (data.gst_pct <= 0) return 'No GST is charged on this order.';
  return data.tax_mode === 'EXCLUSIVE' ? 'GST added to prices.' : 'Prices include GST.';
};

function metaRows(data: FoodInvoiceData): [string, string][] {
  const rows: [string, string][] = [
    ['Invoice No', data.invoice_no],
    ['Date', appDateTime(data.issued_at)],
  ];
  if (!isTaxInvoice(data.gst_pct, data.venue_gstin)) return rows;
  const place = gstinState(data.venue_gstin);
  if (place) rows.push(['Place of supply', stateLabel(place)]);
  rows.push(['Reverse charge', 'No']);
  return rows;
}

/** The venue's name, its facts and the guest. Returns the y below them. */
function drawHeader(sheet: Sheet, data: FoodInvoiceData): number {
  const top = drawBand(sheet, { title: invoiceTitle(data), brandName: data.venue_name, partner: true });
  const metaBottom = drawParties(
    sheet,
    {
      label: 'SOLD BY',
      name: data.venue_name,
      nameSize: 16,
      lines: [
        data.venue_address,
        hasGstin(data.venue_gstin) ? `GSTIN: ${data.venue_gstin}` : '',
        data.venue_fssai ? `FSSAI Lic. No: ${data.venue_fssai}` : '',
      ],
    },
    metaRows(data),
    top
  );
  const contact = [data.customer_phone, data.table_label ? `Table ${data.table_label}` : ''].filter(Boolean).join('  ·  ');
  return drawCard(sheet, { label: 'BILLED TO', name: data.customer_name, lines: [{ text: contact }] }, metaBottom + 14);
}

/**
 * The tax as this document may state it: the GST lines of a tax invoice, or —
 * without a GSTIN — only the money an older order added on top of its prices,
 * so the total still adds up without naming a tax.
 */
function taxRows(data: FoodInvoiceData, money: (n: number) => string): TotalRow[] {
  if (isTaxInvoice(data.gst_pct, data.venue_gstin)) {
    const lines = intraStateLines(data.gst_pct, data.cgst, data.sgst, gstinState(data.venue_gstin));
    return [
      { label: 'Taxable value', value: money(data.taxable) },
      ...lines.map((tax) => ({ label: tax.label, value: money(tax.amount) })),
    ];
  }
  if (data.gst_pct <= 0 || data.tax_mode !== 'EXCLUSIVE') return [];
  return [{ label: 'Additional charges', value: money(data.cgst + data.sgst) }];
}

function totalRows(data: FoodInvoiceData, money: (n: number) => string): TotalRow[] {
  return [
    { label: 'Subtotal', value: money(data.subtotal) },
    ...(data.discount > 0 ? [{ label: `QR order discount (${data.discount_pct}%)`, value: `- ${money(data.discount)}` }] : []),
    ...(data.coupon_discount > 0
      ? [{ label: `Coupon ${data.coupon_code}`, value: `- ${money(data.coupon_discount)}` }]
      : []),
    ...taxRows(data, money),
    // The figure the guest is looking for sits on its own soft band.
    { label: 'Total paid', value: money(data.total), strong: true },
  ];
}

/** The room the Duncit wordmark takes under the notes. */
const WORDMARK_ROOM = 24;

/**
 * How the prices meet the tax, the payment and who issued the bill, with the
 * Duncit wordmark under them. One block, so a second page never carries the
 * mark on its own.
 */
function drawNotes(sheet: Sheet, data: FoodInvoiceData, top: number): void {
  const taxNamed = data.gst_pct <= 0 || isTaxInvoice(data.gst_pct, data.venue_gstin);
  const currencyNote = pdfCurrencyNote(data.currency_symbol);
  const notes: Note[] = [
    ...(taxNamed ? [{ text: taxNote(data) }] : []),
    ...(currencyNote ? [{ text: currencyNote }] : []),
    ...(data.payment_reference ? [{ text: `Paid online · Payment reference: ${data.payment_reference}` }] : []),
    ...(data.refund_note ? [{ text: data.refund_note, space: 3, style: { bold: true, color: PDF_PALETTE.ink } }] : []),
    {
      text: `Issued by ${data.venue_name}. Ordered on Duncit. This is a computer-generated invoice and does not require a signature.`,
      space: 12,
      style: { size: 8, align: 'center', gap: 8 },
    },
  ];
  const y = drawNoteBlock(sheet, notes, top, WORDMARK_ROOM);
  const { doc, left, right } = sheet;
  if (WORDMARK_RED) doc.image(WORDMARK_RED, (left + right) / 2 - 30, y, { width: 60 });
}

/** The invoice as PDF bytes. */
export async function renderVenueFoodInvoice(data: FoodInvoiceData): Promise<Buffer> {
  // Fetched before drawing starts: nothing can be awaited once pdfkit is writing.
  const photos = await loadPdfThumbs(data.lines.map((item) => item.image_url));
  const withPhotos = data.lines.some((item) => item.image_url);
  return renderPdf((doc) => {
    const sheet = sheetOf(doc);
    const money = moneyFormat(data.currency_symbol);
    let y = drawTable(
      sheet,
      {
        columns: [
          { head: 'ITEM' },
          { head: 'QTY', width: 40, align: 'right' },
          { head: 'RATE', width: 82, align: 'right' },
          { head: 'AMOUNT', width: 90, align: 'right' },
        ],
        rows: data.lines.map((item) => ({
          cells: [item.name, String(item.quantity), money(item.unit), money(item.total)],
          thumb: withPhotos
            ? { label: item.name, photo: item.image_url ? photos.get(item.image_url) : undefined }
            : undefined,
        })),
      },
      drawHeader(sheet, data) + 16
    );
    y = drawTotals(sheet, totalRows(data, money), y + 10);
    drawNotes(sheet, data, y + 16);
    drawDocFooters(sheet, `${data.venue_name} · ${data.invoice_no}`);
  }, A4_PAGE);
}
