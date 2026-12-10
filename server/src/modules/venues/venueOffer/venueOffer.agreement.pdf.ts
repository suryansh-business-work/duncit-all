/**
 * The booking agreement as a one-page PDF — the copy each side is sent and can
 * open from the app. Written to be read at a glance: big plain lines, one fact
 * per row, the cancellation rule in a sentence, and the reader's OWN payout
 * only (the host's copy never shows what the venue takes home, nor the other
 * way round).
 */
import { PDF_PALETTE, pdfCurrency, pdfCurrencyNote, renderPdf } from '@services/pdf/document';
import type { VenueAgreement, VenueOfferParty } from './venueOffer.types';

export interface AgreementPdfData {
  /** Whose copy this is: only that side's payout is printed. */
  side: VenueOfferParty;
  record: VenueAgreement;
  pod_title: string;
  venue_name: string;
  host_name: string;
  /** Already formatted in the admin's time zone and format. */
  date: string;
  time: string;
  agreed_on: string;
  cutoff: string | null;
  currency_symbol: string;
}

type Doc = PDFKit.PDFDocument;

const LEFT = 48;
const WIDTH = 499;
const LABEL_WIDTH = 190;

const MODEL_WORDS: Record<string, string> = {
  PER_GUEST: 'per guest',
  PER_HOUR: 'per hour',
  FLAT: 'for the booking',
  FREE: 'free (no charge)',
};

const amount = (symbol: string, value: number) =>
  `${pdfCurrency(symbol)}${(Math.round(value * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function header(doc: Doc, data: AgreementPdfData) {
  doc.rect(0, 0, doc.page.width, 92).fill(PDF_PALETTE.accent);
  doc.fillColor(PDF_PALETTE.paper).font('Helvetica-Bold').fontSize(22).text('Booking Agreement', LEFT, 28);
  doc.font('Helvetica').fontSize(10).text(`${data.record.agreement_no}  ·  Agreed on ${data.agreed_on}`, LEFT, 60);
}

function row(doc: Doc, label: string, value: string, y: number): number {
  doc.font('Helvetica').fontSize(11).fillColor(PDF_PALETTE.muted).text(label, LEFT, y, { width: LABEL_WIDTH });
  doc.font('Helvetica-Bold').fontSize(12).fillColor(PDF_PALETTE.ink).text(value, LEFT + LABEL_WIDTH, y, { width: WIDTH - LABEL_WIDTH });
  const height = Math.max(doc.heightOfString(value, { width: WIDTH - LABEL_WIDTH }), 14);
  const bottom = y + height + 10;
  doc.moveTo(LEFT, bottom - 5).lineTo(LEFT + WIDTH, bottom - 5).strokeColor(PDF_PALETTE.line).stroke();
  return bottom;
}

/** The venue's price in words: "INR 250 per guest (at least 8 guests)". */
function venuePrice(data: AgreementPdfData): string {
  const { record, currency_symbol: symbol } = data;
  if (record.model === 'FREE') return MODEL_WORDS.FREE;
  const floor = record.model === 'PER_GUEST' && record.venue_min_guests > 0 ? ` (at least ${record.venue_min_guests} guests)` : '';
  return `${amount(symbol, record.rate)} ${MODEL_WORDS[record.model] ?? ''}${floor}`.trim();
}

function terms(doc: Doc, data: AgreementPdfData, top: number): number {
  const { record, currency_symbol: symbol } = data;
  let y = top;
  y = row(doc, 'Pod', data.pod_title, y);
  y = row(doc, 'Venue', data.venue_name, y);
  y = row(doc, 'Host', data.host_name, y);
  y = row(doc, 'Date', data.date, y);
  y = row(doc, 'Time', data.time, y);
  y = row(doc, 'Venue price', venuePrice(data), y);
  y = row(doc, 'Ticket price', record.ticket_price > 0 ? amount(symbol, record.ticket_price) : 'Free', y);
  y = row(doc, 'Seats', `${record.max_paid_guests} paid guests + 1 host`, y);
  if (record.min_paid_guests) {
    y = row(doc, 'Pod goes ahead at', `${record.min_paid_guests} paid guests (the host's seat does not count)`, y);
  }
  if (data.cutoff) y = row(doc, 'Booking cutoff', data.cutoff, y);
  return y;
}

function rule(doc: Doc, data: AgreementPdfData, top: number): number {
  const { record } = data;
  if (!record.min_paid_guests || !data.cutoff) return top;
  const text = `If fewer than ${record.min_paid_guests} guests have paid by ${data.cutoff}, the pod is cancelled, every guest gets a 100% refund and the venue's time is freed.`;
  doc.roundedRect(LEFT, top + 6, WIDTH, 52, 8).fill(PDF_PALETTE.accentSoft);
  doc.font('Helvetica').fontSize(11).fillColor(PDF_PALETTE.ink).text(text, LEFT + 14, top + 16, { width: WIDTH - 28 });
  return top + 70;
}

function payout(doc: Doc, data: AgreementPdfData, top: number): number {
  const { record, side, currency_symbol: symbol } = data;
  const min = side === 'HOST' ? record.host_payout_min : record.venue_payout_min;
  const max = side === 'HOST' ? record.host_payout_max : record.venue_payout_max;
  doc.font('Helvetica-Bold').fontSize(14).fillColor(PDF_PALETTE.ink).text('Your net payout', LEFT, top + 8);
  doc.font('Helvetica').fontSize(9).fillColor(PDF_PALETTE.muted).text('Only on your copy', LEFT, top + 28);
  const boxTop = top + 44;
  const half = (WIDTH - 12) / 2;
  const box = (x: number, label: string, value: number, guests: number) => {
    doc.roundedRect(x, boxTop, half, 70, 8).strokeColor(PDF_PALETTE.line).stroke();
    doc.font('Helvetica').fontSize(10).fillColor(PDF_PALETTE.muted).text(label, x + 14, boxTop + 12, { width: half - 28 });
    doc.font('Helvetica-Bold').fontSize(20).fillColor(PDF_PALETTE.ink).text(amount(symbol, value), x + 14, boxTop + 28, { width: half - 28 });
    doc.font('Helvetica').fontSize(9).fillColor(PDF_PALETTE.muted).text(`at ${guests} paid guests`, x + 14, boxTop + 52, { width: half - 28 });
  };
  box(LEFT, 'MIN  ·  when the pod goes ahead', min, record.confirm_at_paid_guests);
  box(LEFT + half + 12, 'MAX  ·  when every seat sells', max, record.max_paid_guests);
  return boxTop + 84;
}

function signatures(doc: Doc, data: AgreementPdfData, top: number): number {
  const venueWay = data.record.auto_accepted ? 'Venue agreed (accepted automatically, as set by the venue)' : 'Venue agreed';
  doc.font('Helvetica-Bold').fontSize(11).fillColor(PDF_PALETTE.ink);
  doc.text(`[x] Host agreed  ·  [x] ${venueWay}`, LEFT, top + 8, { width: WIDTH });
  return top + 30;
}

/** The PDF bytes for one side's copy. */
export function renderAgreementPdf(data: AgreementPdfData): Promise<Buffer> {
  return renderPdf((doc) => {
    header(doc, data);
    let y = terms(doc, data, 116);
    y = rule(doc, data, y);
    y = payout(doc, data, y);
    y = signatures(doc, data, y);
    const note = pdfCurrencyNote(data.currency_symbol);
    const footer = ['Payouts are estimates after GST, fees and commission, and settle on the guests who pay.', note]
      .filter(Boolean)
      .join(' ');
    doc.font('Helvetica').fontSize(8).fillColor(PDF_PALETTE.muted).text(footer, LEFT, Math.max(y + 16, 770), { width: WIDTH });
  });
}

/** The file name the agreement travels under — the same in the email, on WhatsApp and when opened from the app. */
export const agreementPdfFilename = (agreementNo: string) => `${agreementNo}.pdf`;
