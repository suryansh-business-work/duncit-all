import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { PDF_PALETTE } from '@services/pdf/document';
import { WORDMARK_WHITE, fitText } from '@services/pdf/money-layout';

export interface TicketPdfData {
  brand: string;
  ticket_code: string;
  status: string;
  qr_token: string;
  event_title: string;
  date_label: string;
  mode: string;
  venue_name: string | null;
  venue_address: string | null;
  meeting_platform: string | null;
  attendee_name: string;
  attendee_email: string;
  /** People this one ticket admits. 1 for a single booking and for legacy tickets. */
  seats: number;
}

/** The ticket's brand colour — the wallet passes wear it too. */
export const TICKET_ACCENT = '#F82D2F';

const { accent, accentSoft, accentLine, ink, muted, paper, success } = PDF_PALETTE;
const BAND = 64;
const STUB_WIDTH = 200;
const LEFT = 28;

/** The ticket's page size. Exported so a document that opens WITH a ticket
  * starts at the right size before anything is drawn. */
export const TICKET_PAGE = { size: 'A5' as const, layout: 'landscape' as const, margin: 0 };

/** The QR is the only asynchronous part, so it is rendered before drawing. */
export const ticketQr = (token: string) =>
  QRCode.toBuffer(token, { margin: 1, width: 320, errorCorrectionLevel: 'M' });

/**
 * `text` in the current font, cut with an ellipsis after `lines` lines: a
 * ticket is one small page, so a long name must never push the rest off it.
 * Returns the height it took.
 */
function clamped(doc: PDFKit.PDFDocument, text: string, y: number, width: number, lines: number): number {
  const max = doc.currentLineHeight(true) * lines;
  const height = Math.min(doc.heightOfString(text, { width }), max);
  doc.text(text, LEFT, y, { width, height: max + 1, ellipsis: true });
  return height;
}

/** The brand band: the Duncit wordmark, or the business name when it cannot be drawn. */
function drawTicketBand(doc: PDFKit.PDFDocument, brand: string): void {
  doc.rect(0, 0, doc.page.width, BAND).fill(accent);
  let drawn = false;
  if (WORDMARK_WHITE) {
    try {
      doc.image(WORDMARK_WHITE, LEFT, 17, { fit: [120, 30], valign: 'center' });
      drawn = true;
    } catch {
      drawn = false;
    }
  }
  doc.fillColor(paper).font('Helvetica-Bold').fontSize(20);
  if (!drawn) doc.text(fitText(doc, brand, doc.page.width / 2), LEFT, 22, { lineBreak: false });
  doc.fontSize(12).text('EVENT TICKET', doc.page.width / 2, 27, { width: doc.page.width / 2 - LEFT, align: 'right' });
}

/** The half the door keeps: the QR, the code, the status and how many it admits. */
function drawStub(doc: PDFKit.PDFDocument, data: TicketPdfData, qrPng: Buffer, seats: number): void {
  const stubX = doc.page.width - STUB_WIDTH;
  doc.rect(stubX, BAND, STUB_WIDTH, doc.page.height - BAND).fill(accentSoft);

  // Perforation
  doc.save();
  doc.lineWidth(1).dash(4, { space: 4 }).strokeColor(accentLine);
  doc.moveTo(stubX, BAND).lineTo(stubX, doc.page.height).stroke();
  doc.restore();

  const qrSize = 150;
  const qrX = stubX + (STUB_WIDTH - qrSize) / 2;
  const centred = { width: STUB_WIDTH, align: 'center' as const };
  doc.image(qrPng, qrX, 88, { width: qrSize, height: qrSize });
  doc.fillColor(muted).fontSize(8).font('Helvetica').text('SCAN AT ENTRY', stubX, 248, centred);
  doc.fillColor(ink).fontSize(13).font('Helvetica-Bold').text(data.ticket_code, stubX, 262, centred);
  doc.fillColor(data.status === 'CHECKED_IN' ? success : accent).fontSize(9).text(data.status, stubX, 282, centred);
  // How many people it lets in has to be readable without opening anything.
  if (seats > 1) doc.fillColor(ink).fontSize(11).text(`ADMITS ${seats}`, stubX, 298, centred);
}

/**
 * Draw the ticket onto the CURRENT page of a document.
 *
 * Split out from the single-file export so the same ticket can be page one of
 * a document whose page two is the invoice — one file for the buyer instead of
 * two, without a second renderer that could drift from this one.
 */
export function drawTicket(doc: PDFKit.PDFDocument, data: TicketPdfData, qrPng: Buffer): void {
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(paper);
  drawTicketBand(doc, data.brand);

  // Left: event details
  const width = doc.page.width - STUB_WIDTH - LEFT - 24;
  let y = 88;
  doc.fillColor(muted).fontSize(9).font('Helvetica').text('EVENT', LEFT, y);
  y += 14;
  doc.fillColor(ink).fontSize(18).font('Helvetica-Bold');
  // A long name steps down a size and takes a third line before it is ever cut.
  const long = doc.heightOfString(data.event_title, { width }) > doc.currentLineHeight(true) * 2;
  if (long) doc.fontSize(15);
  y += clamped(doc, data.event_title, y, width, long ? 3 : 2) + 12;

  const row = (label: string, value: string, lines = 1) => {
    doc.fillColor(muted).fontSize(8.5).font('Helvetica').text(label, LEFT, y);
    doc.fillColor(ink).fontSize(11).font('Helvetica-Bold');
    y += 11 + clamped(doc, value || '—', y + 11, width, lines) + 8;
  };
  const virtual = data.mode === 'VIRTUAL';
  row('WHEN', data.date_label);
  row(virtual ? 'MEETING' : 'VENUE', virtual ? data.meeting_platform || 'Online' : data.venue_name || '—', 2);
  if (!virtual && data.venue_address) row('ADDRESS', data.venue_address, 2);
  row('ATTENDEE', `${data.attendee_name}  ·  ${data.attendee_email}`, 3);
  // Only when it admits more than the buyer, so a single-seat ticket stays short.
  const seats = Math.max(1, Math.floor(Number(data.seats) || 1));
  if (seats > 1) row('ADMITS', `${seats} people`);

  drawStub(doc, data, qrPng, seats);
}

/** Renders a single, designed event-ticket PDF with an embedded verifiable QR. */
export async function generateTicketPdf(data: TicketPdfData): Promise<Buffer> {
  const qrPng = await ticketQr(data.qr_token);
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument(TICKET_PAGE);
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      drawTicket(doc, data, qrPng);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
