import { PDF_PALETTE, loadPdfImage, pdfCurrencyNote, renderPdf } from '@services/pdf/document';
import { hasGstin, plainTitle } from '@services/pdf/gst';
import {
  A4_PAGE,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNote,
  drawParties,
  drawTable,
  drawTerms,
  drawTotals,
  moneyFormat,
  sheetOf,
} from '@services/pdf/money-layout';
import { appDate } from '@utils/app-time';

export interface ProductInvoiceLine {
  name: string;
  qty: number;
  unit_cost: number;
  gross: number;
  commission_pct: number;
  commission: number;
  net: number;
}

export interface ProductInvoiceData {
  title: string;
  invoice_no: string;
  invoice_date: Date;
  pod_title: string;
  seller_name: string;
  seller_email: string;
  business_name: string;
  business_address: string;
  business_gstin: string;
  currency_symbol: string;
  items: ProductInvoiceLine[];
  gross_total: number;
  commission_total: number;
  /** GST charged on top of the commission, taken from the payout at approval; absent or 0 when none is. */
  commission_gst?: number;
  net_total: number;
  invoice_logo_url?: string;
  invoice_terms?: string;
  invoice_footer_note?: string;
}

/** Per-seller product invoice for products sold on a completed pod. */
export async function generateProductInvoicePdf(d: ProductInvoiceData): Promise<Buffer> {
  const logo = await loadPdfImage(d.invoice_logo_url);
  const registered = hasGstin(d.business_gstin);
  return renderPdf((doc) => {
    const sheet = sheetOf(doc);
    const money = moneyFormat(d.currency_symbol);
    const fmt = (n: number) => money(Number(n) || 0);
    const top = drawBand(sheet, {
      title: registered ? d.title : plainTitle(d.title),
      brandName: d.business_name,
      logo,
    });
    let y = drawParties(
      sheet,
      {
        label: 'FROM',
        name: d.business_name,
        lines: [d.business_address, registered ? `GSTIN: ${d.business_gstin}` : ''],
      },
      [
        ['Invoice No', d.invoice_no],
        ['Date', appDate(d.invoice_date)],
        ['Pod', d.pod_title],
      ],
      top
    );
    y = drawCard(
      sheet,
      { label: 'PAYABLE TO · SELLER', name: d.seller_name, lines: [{ text: d.seller_email }] },
      y + 14
    );
    y = drawTable(
      sheet,
      {
        columns: [
          { head: 'PRODUCT' },
          { head: 'QTY', width: 30, align: 'right' },
          { head: 'GROSS', width: 84, align: 'right' },
          { head: 'COMMISSION', width: 66, align: 'right' },
          { head: 'NET', width: 84, align: 'right' },
        ],
        rows: d.items.map((item) => ({
          cells: [item.name, String(item.qty), fmt(item.gross), `${item.commission_pct}%`, fmt(item.net)],
        })),
      },
      y + 16
    );
    y = drawTotals(
      sheet,
      [
        { label: 'Gross', value: fmt(d.gross_total) },
        { label: 'Duncit commission', value: fmt(d.commission_total) },
        ...(d.commission_gst ? [{ label: 'GST on commission', value: fmt(d.commission_gst) }] : []),
        { label: 'Net payable', value: fmt(d.net_total), strong: true },
      ],
      y + 10
    );
    y += 16;
    const currencyNote = pdfCurrencyNote(d.currency_symbol);
    if (currencyNote) y = drawNote(sheet, currencyNote, y, { bold: true, color: PDF_PALETTE.ink });
    y = drawTerms(sheet, d.invoice_terms, y);
    drawNote(
      sheet,
      d.invoice_footer_note || 'This is a computer-generated document and does not require a signature.',
      y + 10,
      { size: 8, align: 'center' }
    );
    drawDocFooters(sheet, `${d.business_name} · ${d.invoice_no}`);
  }, A4_PAGE);
}
