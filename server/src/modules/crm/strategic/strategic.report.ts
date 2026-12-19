import { PDF_PALETTE, drawPdfFooters, pdfSafeText, renderPdf } from '@services/pdf/document';
import { appDate, appDateTime } from '@utils/app-time';
import { STRATEGIC_TYPES } from './strategic.constants';
import type { Report, ReportRow } from './strategic.export';
import { BAND, FOOTER_ZONE, MAP_INNER, MAP_SIZE, TYPE_NAME, drawBand, drawMapSquare, drawNotes, drawTable, km, plotAround, sheetOf, textLines as lines, type MapPoint, type Sheet, type TableColumn } from './strategic.sheet';

/** The printed network report, drawn with the parts both Strategic reports share (strategic.sheet.ts). */

const { ink, muted } = PDF_PALETTE;

/** The address on one line, with the area and city only when it does not name them itself. */
export function fullAddress({ address, area, city }: Pick<Report['anchor'], 'address' | 'area' | 'city'>): string {
  const written = address.toLowerCase();
  return [address, ...[area, city].filter((part) => !written.includes(part.toLowerCase()))].filter(Boolean).join(', ');
}

const rupees = (value: number | null, suffix: string) => (value === null ? '' : `INR ${value.toLocaleString('en-IN')} ${suffix}`);

/** Where each result sits on the map square, the anchor at its centre. Results with no place, or a place-less anchor, are left out. */
export function plot(report: Pick<Report, 'anchor' | 'rows'>, size: number): { points: MapPoint[]; reach_km: number } {
  const { lat, lng } = report.anchor;
  if (lat === null || lng === null) return { points: [], reach_km: 0 };
  const placed = report.rows.flatMap(({ entity }) => (entity.lat === null || entity.lng === null ? [] : [{ lat: entity.lat, lng: entity.lng, type: entity.entity_type }]));
  return plotAround({ lat, lng }, placed, size);
}

/** "Venue, Cafe": what a record is, with its category when one is known. */
const kindOf = (entity: Report['anchor']) => [TYPE_NAME[entity.entity_type], entity.category].filter(Boolean).join(', ');

function drawSummary({ doc, left }: Sheet, report: Report, width: number): number {
  const { anchor } = report;
  const address = fullAddress(anchor);
  const byType = STRATEGIC_TYPES.map((type) => `${TYPE_NAME[type]}: ${report.rows.filter((row) => row.entity.entity_type === type).length}`);
  doc.fillColor(ink).fontSize(14).font('Helvetica-Bold').text(pdfSafeText(anchor.name), left, BAND + 16, { width });
  doc.fillColor(muted).fontSize(9).font('Helvetica');
  const facts = [
    kindOf(anchor),
    address || 'No verified location was found',
    `Radius: ${report.radius_km === null ? 'all connections' : km(report.radius_km)}`,
    `Generated: ${appDateTime(report.generated_at)}`,
    `Connections listed: ${report.rows.length} of ${report.total}`,
    byType.join('   '),
  ];
  for (const fact of facts) doc.text(pdfSafeText(fact), left, doc.y + 4, { width });
  return doc.y;
}

function straightLine({ distance_km, distance_approximate }: ReportRow): string {
  if (distance_km === null) return 'Distance unknown';
  return `${km(distance_km)} straight line${distance_approximate ? ', approximate' : ''}`;
}

/** What one row prints in each column, as plain text. */
export function printable(row: ReportRow): string[] {
  const { entity, pricing, capacity } = row;
  const contact = row.contacts.find((one) => one.phone || one.email);
  const [event] = row.events;
  return [
    lines(entity.name, kindOf(entity), [entity.area, entity.city].filter(Boolean).join(', ')),
    lines(
      straightLine(row),
      row.walking && `${km(row.walking.distance_km)} walk, ${row.walking.minutes} min`,
      row.driving && `${km(row.driving.distance_km)} drive, ${row.driving.minutes} min`
    ),
    lines(`Quality: ${entity.quality_score ?? 'not scored'}`, `Compatibility: ${row.compatibility?.score ?? 'not scored'}`),
    lines(`Past events: ${row.past_events}`, event && [event.title, appDate(event.date)].filter(Boolean).join(', ')),
    lines(
      rupees(pricing.ticket_price, 'a ticket'),
      rupees(pricing.per_person_price, 'a person'),
      rupees(pricing.session_cost, 'a session'),
      capacity.max === null ? '' : `Up to ${capacity.max} people`
    ) || '-',
    lines(contact?.name, contact?.phone, contact?.email, row.website) || 'No public contact',
    lines(entity.crm_url, ...row.sources.slice(0, 2)) || '-',
  ].map(pdfSafeText);
}

const COLUMNS: readonly TableColumn[] = [
  { head: 'NAME', width: 130 },
  { head: 'DISTANCE', width: 115 },
  { head: 'SCORES', width: 85 },
  { head: 'EVENTS', width: 105 },
  { head: 'PRICE AND CAPACITY', width: 105 },
  { head: 'CONTACT', width: 115 },
  { head: 'CRM AND SOURCES', width: 115 },
];

/** Draw the report. `options` lets a test ask for an uncompressed file. */
export function reportPdf(report: Report, limitations: readonly string[], options: PDFKit.PDFDocumentOptions = {}): Promise<Buffer> {
  return renderPdf(
    (doc) => {
      const sheet = sheetOf(doc);
      drawBand(sheet, 'STRATEGIC NETWORK REPORT');
      const textEnd = drawSummary(sheet, report, sheet.right - sheet.left - MAP_SIZE - 24);
      const { points, reach_km } = plot(report, MAP_INNER);
      const mapEnd = drawMapSquare(sheet, points, `Circle: ${km(reach_km)} from the anchor. North is up.`, STRATEGIC_TYPES);
      const end = drawTable(sheet, COLUMNS, report.rows.map(printable), Math.max(textEnd, mapEnd) + 12);
      drawNotes(sheet, limitations, end);
      drawPdfFooters(doc, { left: sheet.left, right: sheet.right, zone: FOOTER_ZONE, note: `Strategic network: ${pdfSafeText(report.anchor.name)}. Internal use only.` });
    },
    { layout: 'landscape', bufferPages: true, ...options }
  );
}
