import { fromZonedTime } from 'date-fns-tz';
import { PDF_PALETTE, loadPdfImage, pdfCurrency, renderPdf } from '@services/pdf/document';
import { hasGstin } from '@services/pdf/gst';
import {
  A4_PAGE,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNote,
  drawParties,
  drawTable,
  drawTotals,
  ensureRoom,
  sheetOf,
  supportLine,
  type Column,
  type Sheet,
} from '@services/pdf/money-layout';
import { appDate, appDateTime, appFormat, appTime } from '@utils/app-time';
import type { WalletStatement, WalletStatementRow } from './walletStatement.service';

/**
 * The wallet account statement as a PDF, in the shared money-document layout
 * (brand band, business block, soft account card, accent table header, right-
 * aligned totals) and laid out the way a bank statement reads: opening balance,
 * one dated row per ledger entry with its running balance, closing balance.
 *
 * Nothing about the business is written here. The name, address, GSTIN, logo
 * and support contacts are the ones Finance > Invoice Management holds, passed
 * in by the caller — the same source the invoice prints from.
 *
 * Pages are buffered so the footer can say "Page x of y", and the table header
 * is redrawn at the top of every page a long statement runs onto.
 */
export interface StatementBranding {
  business_name: string;
  business_address: string;
  business_gstin: string;
  support_email: string;
  support_phone: string;
  logo_url: string;
}

const amount = (value: number) => value.toFixed(2);
/** A debit or credit cell: blank rather than 0.00 on the side the row did not move. */
const movement = (value: number) => (value > 0 ? amount(value) : '');

/** A period day ('yyyy-MM-dd') in the admin's date pattern, read in the statement's own zone. */
const dayLabel = (day: string, zone: string) => appDate(fromZonedTime(`${day}T00:00:00`, zone));

/** The issuer beside the statement's facts. Returns the y below both. */
function drawMeta(sheet: Sheet, s: WalletStatement, branding: StatementBranding, top: number): number {
  return drawParties(
    sheet,
    {
      label: 'FROM',
      name: branding.business_name,
      lines: [
        branding.business_address,
        hasGstin(branding.business_gstin) ? `GSTIN: ${branding.business_gstin}` : '',
      ],
    },
    [
      ['Statement period', `${dayLabel(s.period_from, s.time_zone)} to ${dayLabel(s.period_to, s.time_zone)}`],
      ['Generated', appDateTime(s.generated_at)],
      ['Time zone', `${s.time_zone} (UTC${appFormat(s.generated_at, 'xxx')})`],
      ['Currency', pdfCurrency(s.currency_symbol).trim()],
    ],
    top
  );
}

/** The account holder card, with the opening and closing balance when they reconcile. */
function drawAccountCard(sheet: Sheet, s: WalletStatement, top: number): number {
  const balances =
    s.opening_balance !== null && s.closing_balance !== null
      ? [
          { label: 'Opening balance', value: amount(s.opening_balance) },
          { label: 'Closing balance', value: amount(s.closing_balance), strong: true },
        ]
      : undefined;
  return drawCard(
    sheet,
    { label: 'ACCOUNT HOLDER', name: s.account_name, lines: [{ text: s.account_email }], aside: balances },
    top
  );
}

const subLine = (row: WalletStatementRow) => `Ref: ${row.reference}  ·  ${row.status}`;

/** One dated row per ledger entry, with its running balance when the ledger reconciled. */
function drawEntries(sheet: Sheet, s: WalletStatement, top: number): number {
  const balance = s.balances_reconciled;
  const columns: Column[] = [
    { head: 'DATE', width: 80 },
    { head: 'DETAILS' },
    { head: 'DEBIT', width: 60, align: 'right' },
    { head: 'CREDIT', width: 60, align: 'right' },
    ...(balance ? [{ head: 'BALANCE', width: 70, align: 'right' as const }] : []),
  ];
  const rows = s.rows.map((row) => ({
    cells: [
      { text: appDate(row.occurred_at), sub: appTime(row.occurred_at) },
      { text: row.description, sub: subLine(row) },
      movement(row.debit),
      movement(row.credit),
      ...(balance ? [{ text: row.balance === null ? '' : amount(row.balance), bold: true }] : []),
    ],
  }));
  const continued = `Account statement - ${s.account_name} - ${s.period_from} to ${s.period_to} (continued)`;
  const y = drawTable(sheet, { columns, rows, continued }, top);
  if (s.rows.length > 0) return y;
  return drawNote(sheet, 'No transactions in this period.', y + 6, { size: 10, align: 'center', gap: 14 });
}

function summaryLines(s: WalletStatement): { label: string; value: string; strong?: boolean }[] {
  const t = s.totals;
  const lines: { label: string; value: string; strong?: boolean }[] = [];
  if (s.opening_balance !== null) lines.push({ label: 'Opening balance', value: amount(s.opening_balance) });
  lines.push(
    { label: `Total credits (${t.transaction_count} transactions in all)`, value: amount(t.total_credits) },
    { label: 'Total debits', value: amount(t.total_debits) }
  );
  if (s.closing_balance !== null) lines.push({ label: 'Closing balance', value: amount(s.closing_balance), strong: true });
  lines.push(
    { label: 'Earnings credited', value: amount(t.earnings_credited) },
    { label: 'Withdrawals requested', value: amount(t.withdrawals_requested) },
    { label: 'Withdrawals paid', value: amount(t.withdrawals_paid) },
    { label: 'Withdrawals pending', value: amount(t.withdrawals_pending) },
    { label: 'Withdrawals rejected', value: amount(t.withdrawals_rejected) },
    { label: 'Rejected withdrawals returned', value: amount(t.reversals_credited) }
  );
  return lines;
}

/** The totals block, kept whole: it moves to a fresh page rather than splitting across two. */
function drawSummary(sheet: Sheet, s: WalletStatement, top: number): void {
  const lines = summaryLines(s);
  let y = ensureRoom(sheet, top + 10, lines.length * 18 + 60);
  y = drawNote(sheet, 'Summary for the period', y, { size: 10, bold: true, color: PDF_PALETTE.ink, gap: 8 });
  y = drawTotals(sheet, lines, y);
  if (!s.balances_reconciled) {
    drawNote(
      sheet,
      'Opening, running and closing balances are not shown: the wallet ledger could not be reconciled for this period. Every amount above is exactly as recorded. Please contact support.',
      y + 8,
      { size: 8.5 }
    );
  }
}

/** Render the statement. The logo is the only asynchronous part and is fetched before drawing starts. */
export async function walletStatementPdf(statement: WalletStatement, branding: StatementBranding): Promise<Buffer> {
  const logo = await loadPdfImage(branding.logo_url);
  return renderPdf((doc) => {
    const sheet = sheetOf(doc);
    const top = drawBand(sheet, { title: 'ACCOUNT STATEMENT', brandName: branding.business_name, logo });
    const metaBottom = drawMeta(sheet, statement, branding, top);
    const cardBottom = drawAccountCard(sheet, statement, metaBottom + 14);
    const rowsBottom = drawEntries(sheet, statement, cardBottom + 16);
    drawSummary(sheet, statement, rowsBottom);
    drawDocFooters(sheet, 'This is a computer-generated statement and does not require a signature.', {
      support: supportLine(branding.support_email, branding.support_phone),
    });
  }, A4_PAGE);
}
