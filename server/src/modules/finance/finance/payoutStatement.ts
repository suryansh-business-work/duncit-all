import { generatePayoutPdf } from '@services/payout/payout.pdf';
import { hasGstin } from '@services/pdf/gst';
import { toPaise } from '@utils/money';
import { partyTemplateOf, type IFinanceSettings } from './finance.model';
import type { IPaymentRelease, IPaymentReleaseBreakdown } from './paymentRelease.model';
import { payoutStatementLines } from './payoutStatement.lines';

/**
 * The money a release actually moves, after any TDS / TCS and any GST charged on
 * top of Duncit's commission recorded on it — ONE definition, because the same number
 * is quoted to the beneficiary by their approval notice and credited to their
 * wallet.
 *
 * They used to compute it separately: the statement fell through
 * `breakdown.payout_amount` and the wallet did not. A release with no
 * `approved_amount` whose breakdown disagreed with the request therefore mailed
 * a statement — and a PDF — for a number that was never credited.
 */
export function releasePayout(
  doc: Pick<IPaymentRelease, 'approved_amount' | 'amount_requested' | 'tax' | 'commission_invoice'>
): number {
  const approved = doc.approved_amount ?? doc.amount_requested;
  return (toPaise(approved) - toPaise(doc.tax?.total_amount) - toPaise(doc.commission_invoice?.gst_on_top_amount)) / 100;
}

/**
 * The payout statement PDF of a host or venue release that carries a settlement
 * breakdown — mailed on approval, and downloaded again from the wallet.
 */
export async function payoutStatementPdf(doc: IPaymentRelease, b: IPaymentReleaseBreakdown, fs: IFinanceSettings) {
  const isHost = doc.kind === 'HOST_PAYMENT';
  // Through the shared accessor: `label` is this PDF's title, and a row the
  // old partial-save bug stripped would have printed an undefined one.
  const tmpl = partyTemplateOf(fs, isHost ? 'host' : 'venue');
  const content = await generatePayoutPdf({
    statement_type: isHost ? 'HOST' : 'VENUE',
    title: tmpl.label,
    release_id: doc.release_id,
    statement_date: doc.reviewed_at ?? new Date(),
    pod_title: doc.pod_title,
    beneficiary_name: doc.beneficiary_name,
    beneficiary_email: doc.beneficiary_email,
    business_name: fs.business_name,
    business_address: fs.business_address,
    business_gstin: fs.business_gstin,
    currency_symbol: fs.currency_symbol,
    lines: payoutStatementLines(doc, b, hasGstin(fs.business_gstin)),
    invoice_logo_url: fs.invoice_logo_url,
    invoice_support_email: fs.invoice_support_email,
    invoice_support_phone: fs.invoice_support_phone,
    invoice_footer_note: tmpl.footer || fs.invoice_footer_note,
    invoice_terms: tmpl.terms,
  });
  return {
    filename: `payout-${doc.release_id.replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`,
    content,
    contentType: 'application/pdf',
  };
}
