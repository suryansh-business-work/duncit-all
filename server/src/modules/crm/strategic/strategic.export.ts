import * as XLSX from 'xlsx';
import { appDate, appDateTime } from '@utils/app-time';
import type { TableQueryInput } from '@utils/table-query';
import { inSequence } from '@utils/in-sequence';
import type { StrategicViewer } from './strategic.access';
import type { StrategicConfig } from './strategic.config';
import { entitiesByIds } from './strategic.entities';
import { evidenceFor } from './strategic.evidence';
import { jobById } from './strategic.jobs';
import { contactsOf, identityOf, loadProfiles } from './strategic.profile';
import { fullAddress, reportPdf } from './strategic.report';
import { auditFor, seenEntity } from './strategic.service';
import { allResults, resultRows } from './strategic.tables';
import { entityView } from './strategic.view';

/**
 * The network around one anchor as a file: the rows the table shows for the
 * same filters, with contacts and sources. It is handed straight to the
 * person who asked, never stored and never given a public link.
 */

export type ExportFormat = 'PDF' | 'XLSX';

const MAX_ROWS = 300;
const SOURCES_PER_ROW = 5;

export const EXPORT_MIME: Readonly<Record<ExportFormat, string>> = {
  PDF: 'application/pdf',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Said on every report, because each is true of every research. */
export const LIMITATIONS: readonly string[] = [
  'Results come from Duncit records, the CRM and public pages the search providers returned. Other places may exist nearby.',
  'Distances are straight lines between the known coordinates. Route distances and times are shown only where the routing provider gave them.',
  'A blank means no reliable source stated it, not that it is zero.',
];

type ResultRow = Awaited<ReturnType<typeof resultRows>>[number];

export interface ReportRow extends ResultRow {
  contacts: Awaited<ReturnType<typeof contactsOf>>;
  website: string;
  instagram: string;
  sources: string[];
}

export interface Report {
  anchor: ReturnType<typeof entityView>;
  radius_km: number | null;
  generated_at: Date;
  rows: ReportRow[];
  total: number;
}

async function reportRows(anchorId: string, ids: readonly string[], jobId: string | null): Promise<ReportRow[]> {
  const rows = await resultRows(anchorId, ids, jobId);
  const profiles = new Map((await loadProfiles(await entitiesByIds(ids))).map((profile) => [String(profile.entity._id), profile]));
  const complete = await inSequence(rows, async (row): Promise<ReportRow[]> => {
    const profile = profiles.get(row.entity.id);
    if (!profile) return [];
    const { website, instagram } = identityOf(profile);
    const sources = (await evidenceFor(row.entity.id)).map((evidence) => evidence.source_url);
    return [{ ...row, contacts: await contactsOf(profile), website, instagram, sources: [...new Set(sources)].slice(0, SOURCES_PER_ROW) }];
  });
  return complete.flat();
}

const COLUMNS: ReadonlyArray<[string, (row: ReportRow) => string | number | null]> = [
  ['Name', (row) => row.entity.name],
  ['Type', (row) => row.entity.entity_type],
  ['Category', (row) => row.entity.category],
  ['Straight-line distance (km)', (row) => row.distance_km],
  ['Distance is approximate', (row) => (row.distance_approximate ? 'Yes' : 'No')],
  ['Walking distance (km)', (row) => row.walking?.distance_km ?? null],
  ['Walking time (min)', (row) => row.walking?.minutes ?? null],
  ['Driving distance (km)', (row) => row.driving?.distance_km ?? null],
  ['Driving time (min)', (row) => row.driving?.minutes ?? null],
  ['Address', (row) => row.entity.address],
  ['Area', (row) => row.entity.area],
  ['City', (row) => row.entity.city],
  ['PIN code', (row) => row.entity.postal_code],
  ['Past events', (row) => row.past_events],
  ['Ticket price (INR)', (row) => row.pricing.ticket_price],
  ['Price per person (INR)', (row) => row.pricing.per_person_price],
  ['Session cost (INR)', (row) => row.pricing.session_cost],
  ['Capacity from', (row) => row.capacity.min],
  ['Capacity up to', (row) => row.capacity.max],
  ['Members', (row) => row.member_count],
  ['Quality score', (row) => row.entity.quality_score],
  ['Compatibility score', (row) => row.compatibility?.score ?? null],
  ['CRM status', (row) => row.entity.crm_status],
  ['Onboarding status', (row) => row.entity.onboarding_status],
  ['Contact', (row) => row.contacts.map((contact) => [contact.name, contact.role].filter(Boolean).join(', ')).filter(Boolean).join('; ')],
  ['Phone', (row) => row.contacts.map((contact) => contact.phone).filter(Boolean).join('; ')],
  ['Email', (row) => row.contacts.map((contact) => contact.email).filter(Boolean).join('; ')],
  ['Website', (row) => row.website],
  ['Instagram', (row) => (row.instagram ? `https://www.instagram.com/${row.instagram}/` : '')],
  ['Booking links', (row) => row.booking_links.join('; ')],
  ['CRM record', (row) => row.entity.crm_url],
  ['Sources', (row) => row.sources.join('; ')],
];

/** Text a spreadsheet would run as a formula is written as text. */
export const sheetCell = (value: string | number | null) => (typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

function workbook(report: Report): string {
  const { anchor } = report;
  const summary = [
    ['Strategic network report'],
    ['Anchor', sheetCell(anchor.name)],
    ['Type', anchor.entity_type],
    ['Location', sheetCell(fullAddress(anchor))],
    ['Location source', anchor.location_source ?? 'Not found'],
    ['Radius (km)', report.radius_km ?? 'All connections'],
    ['Generated', appDateTime(report.generated_at)],
    ['Connections in this file', report.rows.length],
    ['Connections that match', report.total],
    [],
    ['Limitations'],
    ...LIMITATIONS.map((line) => [line]),
  ];
  const events = report.rows.flatMap((row) => row.events.map((event) => [sheetCell(row.entity.name), sheetCell(event.title), appDate(event.date), sheetCell(event.place), event.price, event.state, event.source_url]));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(summary), 'Summary');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([COLUMNS.map(([name]) => name), ...report.rows.map((row) => COLUMNS.map(([, value]) => sheetCell(value(row))))]), 'Network');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Name', 'Event', 'Date', 'Place', 'Price (INR)', 'State', 'Source'], ...events]), 'Events');
  return XLSX.write(book, { type: 'base64', bookType: 'xlsx' }) as string;
}

export const exportFileName = (prefix: string, name: string, format: ExportFormat) =>
  `${prefix}-${
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .join('-')
      .slice(0, 60) || 'report'
  }.${format.toLowerCase()}`;

export interface ExportRequest {
  anchorId: string;
  jobId: string | null;
  query: TableQueryInput | null | undefined;
  format: ExportFormat;
}

export async function exportNetwork(viewer: StrategicViewer, { anchorId, jobId, query, format }: ExportRequest) {
  const anchor = await seenEntity(viewer, anchorId);
  const job = jobId ? await jobById(jobId) : null;
  const { rows: found, total } = await allResults(anchorId, jobId, query, viewer, MAX_ROWS);
  await auditFor(viewer, { action: 'EXPORT', entity_id: anchorId, detail: `${format}, ${found.length} of ${total}` });
  const report: Report = {
    anchor: entityView(anchor),
    radius_km: job ? (job.config as StrategicConfig).radius_km : null,
    generated_at: new Date(),
    rows: await reportRows(anchorId, found.map((row) => row.target_id), jobId),
    total,
  };
  const base64 = format === 'XLSX' ? workbook(report) : (await reportPdf(report, LIMITATIONS)).toString('base64');
  return { filename: exportFileName('strategic-network', anchor.name, format), mime_type: EXPORT_MIME[format], base64, count: report.rows.length, total };
}
