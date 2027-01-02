import { generatePayoutPdf } from '@services/payout/payout.pdf';
import { partyTemplateOf, type IFinanceSettings } from './finance.model';
import type { IPaymentRelease, IPaymentReleaseBreakdown } from './paymentRelease.model';

/**
 * The money a release actually moves — ONE definition, because the same number
 * is quoted to the beneficiary by their approval notice and credited to their
 * wallet.
 *
 * They used to compute it separately: the statement fell through
 * `breakdown.payout_amount` and the wallet did not. A release with no
 * `approved_amount` whose breakdown disagreed with the request therefore mailed
 * a statement — and a PDF — for a number that was never credited.
 */
export function releasePayout(doc: Pick<IPaymentRelease, 'approved_amount' | 'amount_requested'>): number {
  return doc.approved_amount ?? doc.amount_requested;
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
    collected_total: b.collected_total,
    venue_bill: b.venue_bill,
    gst_pct: b.gst_pct,
    gst_amount: b.gst_amount,
    duncit_pct: b.duncit_pct,
    duncit_amount: b.duncit_amount,
    payout_pct: b.payout_pct,
    payout_amount: releasePayout(doc),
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
