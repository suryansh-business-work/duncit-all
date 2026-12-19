import { PDF_PALETTE, drawPdfFooters, pdfRowHeight, pdfSafeText, renderPdf } from '@services/pdf/document';
import { appDate, appDateTime } from '@utils/app-time';
import type { StrategicType } from './strategic.constants';
import type { Report, ReportRow } from './strategic.export';

/**
 * The printed network report. The map is drawn from the stored coordinates
 * (true to direction and scale around the anchor), so it needs no map
 * provider and shows nothing that was not measured.
 */

const SIDE = 36;
const BAND = 56;
const FOOTER_ZONE = 44;
const MAP_SIZE = 240;
const MAP_MARGIN = 14;
const { accent, ink, muted, line, paper, stripe } = PDF_PALETTE;

/** The same colours the screens use for each type. */
const TYPE_COLOUR: Readonly<Record<StrategicType, string>> = { HOST: '#2e7d32', VENUE: '#1565c0', COMMUNITY: '#7b1fa2' };
const TYPE_NAME: Readonly<Record<StrategicType, string>> = { HOST: 'Host', VENUE: 'Venue', COMMUNITY: 'Community' };

/** The address on one line, with the area and city only when it does not name them itself. */
export function fullAddress({ address, area, city }: Pick<Report['anchor'], 'address' | 'area' | 'city'>): string {
  const written = address.toLowerCase();
  return [address, ...[area, city].filter((part) => !written.includes(part.toLowerCase()))].filter(Boolean).join(', ');
}

interface Sheet {
  doc: PDFKit.PDFDocument;
  left: number;
  right: number;
  bottom: number;
}

const rupees = (value: number | null, suffix: string) => (value === null ? '' : `INR ${value.toLocaleString('en-IN')} ${suffix}`);
const km = (value: number) => `${value.toFixed(1)} km`;
const lines = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join('\n');

export interface MapPoint {
  x: number;
  y: number;
  type: StrategicType;
}

/** Where each result sits on the map square, the anchor at its centre. Results with no place, or a place-less anchor, are left out. */
export function plot(report: Pick<Report, 'anchor' | 'rows'>, size: number): { points: MapPoint[]; reach_km: number } {
  const { lat, lng } = report.anchor;
  if (lat === null || lng === null) return { points: [], reach_km: 0 };
  const placed = report.rows.flatMap(({ entity }) => {
    if (entity.lat === null || entity.lng === null) return [];
    const east = (entity.lng - lng) * 111.32 * Math.cos((lat * Math.PI) / 180);
    return [{ east, north: (entity.lat - lat) * 110.57, type: entity.entity_type as StrategicType }];
  });
  const reach_km = Math.max(0.5, ...placed.map((point) => Math.hypot(point.east, point.north)));
  const scale = size / 2 / reach_km;
  return { points: placed.map(({ east, north, type }) => ({ x: size / 2 + east * scale, y: size / 2 - north * scale, type })), reach_km };
}

function drawBand({ doc, left, right }: Sheet): void {
  doc.rect(0, 0, doc.page.width, BAND).fill(accent);
  doc.fillColor(paper).fontSize(16).font('Helvetica-Bold').text('STRATEGIC NETWORK REPORT', left, 20, { width: right - left, lineBreak: false });
}

/** "Venue, Cafe": what a record is, with its category when one is known. */
const kindOf = (entity: Report['anchor']) => [TYPE_NAME[entity.entity_type as StrategicType], entity.category].filter(Boolean).join(', ');

function drawSummary({ doc, left }: Sheet, report: Report, width: number): number {
  const { anchor } = report;
  const address = fullAddress(anchor);
  const byType = (Object.keys(TYPE_NAME) as StrategicType[]).map((type) => `${TYPE_NAME[type]}: ${report.rows.filter((row) => row.entity.entity_type === type).length}`);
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

function drawMap({ doc, right }: Sheet, report: Report): number {
  const inner = MAP_SIZE - MAP_MARGIN * 2;
  const { points, reach_km } = plot(report, inner);
  const [x, y] = [right - MAP_SIZE, BAND + 16];
  doc.roundedRect(x, y, MAP_SIZE, MAP_SIZE, 6).strokeColor(line).stroke();
  if (points.length === 0) {
    doc.fillColor(muted).fontSize(9).font('Helvetica').text('No mapped places to draw.', x + MAP_MARGIN, y + MAP_SIZE / 2, { width: inner, align: 'center' });
    return y + MAP_SIZE;
  }
  const [left, top] = [x + MAP_MARGIN, y + MAP_MARGIN];
  const centre = { x: left + inner / 2, y: top + inner / 2 };
  doc.circle(centre.x, centre.y, inner / 2).strokeColor(line).stroke();
  for (const point of points) doc.moveTo(centre.x, centre.y).lineTo(left + point.x, top + point.y).strokeColor(line).stroke();
  for (const point of points) doc.circle(left + point.x, top + point.y, 3.5).fill(TYPE_COLOUR[point.type]);
  doc.circle(centre.x, centre.y, 5).fill(accent);
  doc.fillColor(muted).fontSize(7).font('Helvetica').text(`Circle: ${km(reach_km)} from the anchor. North is up.`, x, y + MAP_SIZE + 4, { width: MAP_SIZE, align: 'center' });
  let legend = x;
  for (const type of Object.keys(TYPE_NAME) as StrategicType[]) {
    doc.circle(legend + 4, y + MAP_SIZE + 20, 3).fill(TYPE_COLOUR[type]);
    doc.fillColor(muted).text(TYPE_NAME[type], legend + 10, y + MAP_SIZE + 17, { lineBreak: false });
    legend += MAP_SIZE / 3;
  }
  return y + MAP_SIZE + 30;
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

const HEADS = ['NAME', 'DISTANCE', 'SCORES', 'EVENTS', 'PRICE AND CAPACITY', 'CONTACT', 'CRM AND SOURCES'];
const WIDTHS = [130, 115, 85, 105, 105, 115, 115];

const columnX = (left: number, index: number) => left + WIDTHS.slice(0, index).reduce((sum, width) => sum + width, 0) + 4;

function drawHead({ doc, left, right }: Sheet, y: number): number {
  doc.rect(left, y, right - left, 18).fill(accent);
  doc.fillColor(paper).fontSize(7.5).font('Helvetica-Bold');
  HEADS.forEach((head, index) => doc.text(head, columnX(left, index), y + 6, { width: WIDTHS[index] - 8, lineBreak: false }));
  return y + 22;
}

function drawRows(sheet: Sheet, rows: readonly ReportRow[], start: number): number {
  const { doc, left, right, bottom } = sheet;
  let y = drawHead(sheet, start);
  rows.forEach((row, index) => {
    const cells = printable(row);
    doc.fontSize(7.5).font('Helvetica');
    const height = pdfRowHeight(doc, cells.map((text, column) => ({ text, width: WIDTHS[column] - 8 }))) + 8;
    if (y + height > bottom) {
      doc.addPage();
      y = drawHead(sheet, 30);
    }
    if (index % 2 === 1) doc.rect(left, y - 3, right - left, height).fill(stripe);
    doc.fillColor(ink).fontSize(7.5).font('Helvetica');
    cells.forEach((text, column) => doc.text(text, columnX(left, column), y, { width: WIDTHS[column] - 8 }));
    y += height;
  });
  return y;
}

function drawLimitations({ doc, left, right, bottom }: Sheet, limitations: readonly string[], start: number): void {
  let y = start + 14;
  if (y + 24 + limitations.length * 14 > bottom) {
    doc.addPage();
    y = 36;
  }
  doc.fillColor(ink).fontSize(9).font('Helvetica-Bold').text('Limitations', left, y);
  doc.fillColor(muted).fontSize(8).font('Helvetica');
  for (const text of limitations) doc.text(text, left, doc.y + 3, { width: right - left });
}

/** Draw the report. `options` lets a test ask for an uncompressed file. */
export function reportPdf(report: Report, limitations: readonly string[], options: PDFKit.PDFDocumentOptions = {}): Promise<Buffer> {
  return renderPdf(
    (doc) => {
      const sheet: Sheet = { doc, left: SIDE, right: doc.page.width - SIDE, bottom: doc.page.height - FOOTER_ZONE };
      drawBand(sheet);
      const textEnd = drawSummary(sheet, report, sheet.right - sheet.left - MAP_SIZE - 24);
      const mapEnd = drawMap(sheet, report);
      const end = drawRows(sheet, report.rows, Math.max(textEnd, mapEnd) + 12);
      drawLimitations(sheet, limitations, end);
      drawPdfFooters(doc, { left: sheet.left, right: sheet.right, zone: FOOTER_ZONE, note: `Strategic network: ${pdfSafeText(report.anchor.name)}. Internal use only.` });
    },
    { layout: 'landscape', bufferPages: true, ...options }
  );
}
