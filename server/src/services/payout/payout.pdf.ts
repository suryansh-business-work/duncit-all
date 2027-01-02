import { appDate } from '@utils/app-time';
import { PDF_PALETTE, loadPdfImage, pdfCurrencyNote, renderPdf } from '@services/pdf/document';
import { hasGstin, pctLabel, plainTitle } from '@services/pdf/gst';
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
  supportLine,
  type Sheet,
} from '@services/pdf/money-layout';

export type PayoutStatementType = 'HOST' | 'VENUE';

export interface PayoutStatementData {
  statement_type: PayoutStatementType;
  release_id: string;
  statement_date: Date;
  pod_title: string;
  beneficiary_name: string;
  beneficiary_email: string;
  business_name: string;
  business_address: string;
  business_gstin: string;
  currency_symbol: string;
  collected_total: number;
  venue_bill: number;
  gst_pct: number;
  gst_amount: number;
  duncit_pct: number;
  duncit_amount: number;
  payout_pct: number;
  payout_amount: number;
  // Branding (shared with the invoice generator). All optional.
  invoice_logo_url?: string;
  invoice_support_email?: string;
  invoice_support_phone?: string;
  invoice_footer_note?: string;
  // Per-party invoice template overrides (Finance → Invoices). All optional.
  title?: string;
  invoice_terms?: string;
}

interface PayoutRow {
  label: string;
  value: number;
  sign: '+' | '-' | '=';
}

/**
 * The GST line. With no GSTIN on file the statement may not name GST: nothing
 * to deduct prints nothing, and tax taken by an older settlement stays in the
 * waterfall as a deduction so the figures still add up.
 */
function gstRows(d: PayoutStatementData): PayoutRow[] {
  if (hasGstin(d.business_gstin)) return [{ label: `GST (${pctLabel(d.gst_pct)})`, value: d.gst_amount, sign: '-' }];
  return d.gst_amount > 0 ? [{ label: 'Other deductions', value: d.gst_amount, sign: '-' }] : [];
}

/** The reconciled lines for a host statement; venue uses a leaner waterfall. */
function buildRows(d: PayoutStatementData): PayoutRow[] {
  if (d.statement_type === 'HOST') {
    return [
      { label: 'Total collected', value: d.collected_total, sign: '+' },
      { label: 'Venue bill', value: d.venue_bill, sign: '-' },
      ...gstRows(d),
      { label: `Duncit Taken (${d.duncit_pct}%)`, value: d.duncit_amount, sign: '-' },
      { label: `Your Commission (${d.payout_pct}%)`, value: d.payout_amount, sign: '=' },
    ];
  }
  return [
    { label: 'Venue bill', value: d.venue_bill, sign: '+' },
    ...gstRows(d),
    { label: `Duncit Cut (${d.duncit_pct}%)`, value: d.duncit_amount, sign: '-' },
    { label: `Your Payout (${d.payout_pct}%)`, value: d.payout_amount, sign: '=' },
  ];
}

/** The waterfall: every deduction in the table, the payout itself on the totals band. */
function drawBreakdown(sheet: Sheet, d: PayoutStatementData, top: number): number {
  const fmt = moneyFormat(d.currency_symbol);
  const rows = buildRows(d);
  const end = drawTable(
    sheet,
    {
      columns: [{ head: 'BREAKDOWN' }, { head: 'AMOUNT', width: 130, align: 'right' }],
      rows: rows
        .filter((row) => row.sign !== '=')
        .map((row) => ({ cells: [row.label, `${row.sign === '-' ? '- ' : ''}${fmt(row.value)}`] })),
    },
    top
  );
  const totals = rows
    .filter((row) => row.sign === '=')
    .map((row) => ({ label: row.label, value: fmt(row.value), strong: true }));
  return drawTotals(sheet, totals, end + 10);
}

function drawClosing(sheet: Sheet, d: PayoutStatementData, top: number): void {
  let y = top;
  const currencyNote = pdfCurrencyNote(d.currency_symbol);
  if (currencyNote) y = drawNote(sheet, currencyNote, y, { bold: true, color: PDF_PALETTE.ink });
  const support = supportLine(d.invoice_support_email, d.invoice_support_phone);
  if (support) y = drawNote(sheet, support, y);
  y = drawTerms(sheet, d.invoice_terms, y);
  drawNote(
    sheet,
    d.invoice_footer_note || 'This payout statement is computer-generated and is shared once your pod completion is approved.',
    y + 10,
    { size: 8, align: 'center' }
  );
}

export async function generatePayoutPdf(d: PayoutStatementData): Promise<Buffer> {
  const logo = await loadPdfImage(d.invoice_logo_url);
  const host = d.statement_type === 'HOST';
  const title = d.title || (host ? 'HOST PAYOUT' : 'VENUE PAYOUT');
  const registered = hasGstin(d.business_gstin);

  return renderPdf((doc) => {
    const sheet = sheetOf(doc);
    const top = drawBand(sheet, { title: registered ? title : plainTitle(title), brandName: d.business_name, logo });
    const metaBottom = drawParties(
      sheet,
      {
        label: 'FROM',
        name: d.business_name,
        lines: [d.business_address, registered ? `GSTIN: ${d.business_gstin}` : ''],
      },
      [
        ['Statement No', d.release_id],
        ['Date', appDate(d.statement_date)],
        ['Pod', d.pod_title],
      ],
      top
    );
    const cardBottom = drawCard(
      sheet,
      {
        label: `PAYABLE TO · ${host ? 'HOST' : 'VENUE OWNER'}`,
        name: d.beneficiary_name,
        lines: [{ text: d.beneficiary_email }],
      },
      metaBottom + 14
    );
    const end = drawBreakdown(sheet, d, cardBottom + 16);
    drawClosing(sheet, d, end + 16);
    drawDocFooters(sheet, `${d.business_name} · ${d.release_id}`);
  }, A4_PAGE);
}
