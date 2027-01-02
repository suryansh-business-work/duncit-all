import { PDF_PALETTE, loadPdfImage, pdfCurrencyNote, renderPdf } from '@services/pdf/document';
import { gstinState, stateLabel, taxSplit } from '@services/pdf/gst';
import {
  A4_PAGE,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNote,
  drawParties,
  drawTable,
  drawTotals,
  moneyFormat,
  sheetOf,
  supportLine,
} from '@services/pdf/money-layout';
import { appDate } from '@utils/app-time';
import type { ICommissionInvoice } from '@modules/finance/finance/commissionInvoice.model';

export interface CommissionInvoiceData {
  invoice: ICommissionInvoice;
  pod_title: string;
  release_id: string;
  currency_symbol: string;
  invoice_logo_url?: string;
  invoice_support_email?: string;
  invoice_support_phone?: string;
}

const gstinLine = (gstin: string): string => (gstin ? `GSTIN: ${gstin}` : 'GSTIN: Unregistered');

/** Duncit's tax invoice for the commission it kept from one seller payout. */
export async function generateCommissionInvoicePdf(d: CommissionInvoiceData): Promise<Buffer> {
  const logo = await loadPdfImage(d.invoice_logo_url);
  const { invoice } = d;
  const { supplier, recipient } = invoice;
  const { place, lines } = taxSplit({
    amount: invoice.gst_amount,
    pct: invoice.gst_pct,
    supplierGstin: supplier.gstin,
    placeOfSupply: invoice.place_of_supply,
  });
  const home = gstinState(supplier.gstin);
  return renderPdf((doc) => {
    const sheet = sheetOf(doc);
    const money = moneyFormat(d.currency_symbol);
    const top = drawBand(sheet, { title: 'TAX INVOICE', brandName: supplier.name, logo });
    let y = drawParties(
      sheet,
      {
        label: 'FROM',
        name: supplier.name,
        lines: [supplier.address, gstinLine(supplier.gstin), home ? `State: ${stateLabel(home)}` : ''],
      },
      [
        ['Invoice No', invoice.invoice_no],
        ['Date', appDate(invoice.issued_at)],
        ['Place of supply', place ? stateLabel(place) : ''],
        ['Reverse charge', 'No'],
      ],
      top
    );
    y = drawCard(
      sheet,
      {
        label: 'BILLED TO · SELLER',
        name: recipient.name,
        lines: [{ text: recipient.address }, { text: gstinLine(recipient.gstin) }],
      },
      y + 14
    );
    y = drawTable(
      sheet,
      {
        columns: [
          { head: 'DESCRIPTION' },
          { head: 'SAC', width: 70 },
          { head: 'TAXABLE VALUE', width: 120, align: 'right' },
        ],
        rows: [
          {
            cells: [
              { text: 'Commission on product sales', sub: `${d.pod_title} · Payout ${d.release_id}` },
              invoice.sac,
              money(invoice.taxable_amount),
            ],
          },
        ],
      },
      y + 16
    );
    y = drawTotals(
      sheet,
      [
        { label: 'Taxable value', value: money(invoice.taxable_amount) },
        ...lines.map((line) => ({ label: line.label, value: money(line.amount) })),
        { label: 'Invoice total', value: money(invoice.total_amount), strong: true },
      ],
      y + 10
    );
    y += 16;
    const currencyNote = pdfCurrencyNote(d.currency_symbol);
    if (currencyNote) y = drawNote(sheet, currencyNote, y, { bold: true, color: PDF_PALETTE.ink });
    y = drawNote(sheet, 'The invoice total was deducted from your payout. Nothing further is payable.', y);
    const support = supportLine(d.invoice_support_email, d.invoice_support_phone);
    if (support) y = drawNote(sheet, support, y);
    drawNote(sheet, 'This is a computer-generated invoice and does not require a signature.', y + 10, {
      size: 8,
      align: 'center',
    });
    drawDocFooters(sheet, `${supplier.name} · ${invoice.invoice_no}`);
  }, A4_PAGE);
}
