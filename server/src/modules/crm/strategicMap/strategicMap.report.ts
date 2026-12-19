import { PDF_PALETTE, drawPdfFooters, pdfSafeText, renderPdf } from '@services/pdf/document';
import { appDateTime } from '@utils/app-time';
import { BAND, FOOTER_ZONE, MAP_INNER, MAP_SIZE, TYPE_NAME, drawBand, drawMapSquare, drawNotes, drawTable, km, plotAround, sheetOf, textLines, type Sheet, type TableColumn } from '@modules/crm/strategic/strategic.sheet';
import { NEARBY_TYPES } from './strategicMap.constants';
import type { NearbyReport, NearbyReportRow } from './strategicMap.export';

/** The printed nearby list. Every row carries its record's reference, so the file can be read back in. */

const { ink, muted } = PDF_PALETTE;
const ONBOARDING_WORDS = { ONBOARDED: 'Onboarded', IN_PROGRESS: 'Onboarding in progress', NOT_ONBOARDED: 'Not onboarded' } as const;

function drawSummary({ doc, left }: Sheet, report: NearbyReport, width: number): number {
  const { anchor, centre } = report;
  doc.fillColor(ink).fontSize(14).font('Helvetica-Bold').text(pdfSafeText(anchor.name), left, BAND + 16, { width });
  doc.fillColor(muted).fontSize(9).font('Helvetica');
  const facts = [
    [TYPE_NAME[anchor.entity_type], anchor.category].filter(Boolean).join(', '),
    `Measured from: ${centre.written}`,
    `Radius: ${km(report.radius_km)}`,
    `List made: ${appDateTime(report.refreshed_at)}`,
    `Generated: ${appDateTime(report.generated_at)}`,
    `Records listed: ${report.rows.length} of ${report.total}`,
    NEARBY_TYPES.map((type) => `${TYPE_NAME[type]}: ${report.rows.filter((row) => row.entity_type === type).length}`).join('   '),
  ];
  for (const fact of facts) doc.text(pdfSafeText(fact), left, doc.y + 4, { width });
  return doc.y;
}

const inProgress = ({ in_progress, assigned_to }: NearbyReportRow) => (in_progress ? ['In progress', assigned_to].filter(Boolean).join(': ') : '');

/** What one row prints in each column, as plain text. */
export function printable(row: NearbyReportRow): string[] {
  const contact = row.contacts.find((one) => one.phone || one.email);
  return [
    textLines(row.name, [TYPE_NAME[row.entity_type], row.category].filter(Boolean).join(', '), `Ref: ${row.record_id}`),
    textLines(row.address, [row.area, row.city].filter(Boolean).join(', ')),
    textLines(
      `${km(row.distance_km)} straight line${row.distance_approximate ? ', approximate' : ''}`,
      row.driving && `${km(row.driving.distance_km)} drive, ${row.driving.minutes} min`,
      row.walking && `${km(row.walking.distance_km)} walk, ${row.walking.minutes} min`
    ),
    textLines(`Quality: ${row.quality_score ?? 'not scored'}`, `Compatibility: ${row.compatibility_score}`),
    textLines(row.crm_status || 'Not a CRM lead', inProgress(row), ONBOARDING_WORDS[row.onboarding_status]),
    textLines(contact?.name, contact?.phone, contact?.email) || 'No contact',
    row.crm_url ?? row.partner_url ?? '-',
  ].map(pdfSafeText);
}

const COLUMNS: readonly TableColumn[] = [
  { head: 'NAME', width: 150 },
  { head: 'LOCATION', width: 140 },
  { head: 'DISTANCE', width: 110 },
  { head: 'SCORES', width: 85 },
  { head: 'STATUS', width: 100 },
  { head: 'CONTACT', width: 110 },
  { head: 'CRM RECORD', width: 75 },
];

/** Draw the list. `options` lets a test ask for an uncompressed file. */
export function nearbyPdf(report: NearbyReport, notes: readonly string[], options: PDFKit.PDFDocumentOptions = {}): Promise<Buffer> {
  return renderPdf(
    (doc) => {
      const sheet = sheetOf(doc);
      drawBand(sheet, 'STRATEGIC NEARBY MAP');
      const textEnd = drawSummary(sheet, report, sheet.right - sheet.left - MAP_SIZE - 24);
      const { points } = plotAround(report.centre, report.rows.map((row) => ({ lat: row.lat, lng: row.lng, type: row.entity_type })), MAP_INNER, report.radius_km);
      const mapEnd = drawMapSquare(sheet, points, `Circle: ${km(report.radius_km)} from the centre. North is up.`, NEARBY_TYPES);
      const end = drawTable(sheet, COLUMNS, report.rows.map(printable), Math.max(textEnd, mapEnd) + 12);
      drawNotes(sheet, notes, end);
      drawPdfFooters(doc, { left: sheet.left, right: sheet.right, zone: FOOTER_ZONE, note: `Strategic nearby map: ${pdfSafeText(report.anchor.name)}. Internal use only.` });
    },
    { layout: 'landscape', bufferPages: true, ...options }
  );
}
