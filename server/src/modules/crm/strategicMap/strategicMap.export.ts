import * as XLSX from 'xlsx';
import { appDateTime } from '@utils/app-time';
import type { TableQueryInput } from '@utils/table-query';
import type { StrategicViewer } from '@modules/crm/strategic/strategic.access';
import { badInput } from '@modules/crm/strategic/strategic.config';
import { EXPORT_MIME, exportFileName, sheetCell, type ExportFormat } from '@modules/crm/strategic/strategic.export';
import type { StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import type { StrategicContactRow } from '@modules/crm/strategic/strategic.profile';
import { MAP_LIMITS } from './strategicMap.constants';
import { contactsOfMatches } from './strategicMap.contact';
import type { MapCentre, MapDoc } from './strategicMap.model';
import { nearbyPdf } from './strategicMap.report';
import { allMatches, stageTones } from './strategicMap.tables';
import { matchView, recordView } from './strategicMap.view';

/** A nearby list as a file, with the rows the table shows for the same filters. Handed to the person who asked and never stored. */

/** Said on every file, because each is true of every list. */
export const NEARBY_NOTES: readonly string[] = [
  'Every row is a CRM lead or an onboarded partner Duncit already has. Nothing was searched for outside Duncit.',
  'Distances are straight lines. Driving and walking figures come from Google and are shown only where they were measured.',
  'Approximate means one of the two places is known only to its locality.',
];

export interface NearbyReportRow extends ReturnType<typeof matchView> {
  contacts: StrategicContactRow[];
}

export interface NearbyReport {
  anchor: ReturnType<typeof recordView>;
  /** `written` is what may be printed of the centre. */
  centre: Pick<MapCentre, 'lat' | 'lng'> & { written: string };
  radius_km: number;
  refreshed_at: Date;
  generated_at: Date;
  rows: NearbyReportRow[];
  total: number;
}

/** A person's own address stays out of every file. */
const writtenCentre = ({ is_private, label, address }: MapCentre) => (is_private ? 'Registered address (kept private)' : [label, address].filter(Boolean).join(', '));

const joined = (row: NearbyReportRow, pick: (contact: StrategicContactRow) => string) => [...new Set(row.contacts.map(pick).filter(Boolean))].join('; ');

const COLUMNS: ReadonlyArray<[string, (row: NearbyReportRow) => string | number | null]> = [
  ['Name', (row) => row.name],
  ['Type', (row) => row.entity_type],
  ['Category', (row) => row.category],
  ['Straight-line distance (km)', (row) => row.distance_km],
  ['Distance is approximate', (row) => (row.distance_approximate ? 'Yes' : 'No')],
  ['Driving distance (km)', (row) => row.driving?.distance_km ?? null],
  ['Driving time (min)', (row) => row.driving?.minutes ?? null],
  ['Walking distance (km)', (row) => row.walking?.distance_km ?? null],
  ['Walking time (min)', (row) => row.walking?.minutes ?? null],
  ['Address', (row) => row.address],
  ['Area', (row) => row.area],
  ['City', (row) => row.city],
  ['Quality score', (row) => row.quality_score],
  ['Compatibility score', (row) => row.compatibility_score],
  ['CRM status', (row) => row.crm_status],
  ['In progress', (row) => (row.in_progress ? 'Yes' : 'No')],
  ['Assigned to', (row) => row.assigned_to],
  ['Onboarding status', (row) => row.onboarding_status],
  ['Contact', (row) => joined(row, (contact) => [contact.name, contact.role].filter(Boolean).join(', '))],
  ['Phone', (row) => joined(row, (contact) => contact.phone)],
  ['Email', (row) => joined(row, (contact) => contact.email)],
  ['CRM record', (row) => row.crm_url],
  ['Partner record', (row) => row.partner_url],
  ['Reference', (row) => row.record_id],
];

function workbook(report: NearbyReport): string {
  const summary = [
    ['Strategic nearby map'],
    ['Record', sheetCell(report.anchor.name)],
    ['Type', report.anchor.entity_type],
    ['Measured from', sheetCell(report.centre.written)],
    ['Radius (km)', report.radius_km],
    ['List made', appDateTime(report.refreshed_at)],
    ['Generated', appDateTime(report.generated_at)],
    ['Records in this file', report.rows.length],
    ['Records that match', report.total],
    [],
    ['Notes'],
    ...NEARBY_NOTES.map((line) => [line]),
  ];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(summary), 'Summary');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([COLUMNS.map(([name]) => name), ...report.rows.map((row) => COLUMNS.map(([, value]) => sheetCell(value(row))))]), 'Nearby');
  return XLSX.write(book, { type: 'base64', bookType: 'xlsx' }) as string;
}

export interface NearbyExport {
  query: TableQueryInput | null | undefined;
  format: ExportFormat;
}

/** The file of one map. `record` is written first, so a file nobody could account for is never handed over. */
export async function exportNearby(viewer: StrategicViewer, anchor: StrategicEntityDoc, map: MapDoc | null, { query, format }: NearbyExport, record: (detail: string) => Promise<void>) {
  if (!map?.centre || !map.refreshed_at) throw badInput('Find nearby matches first; there is no list to export yet.');
  const { rows: found, total } = await allMatches(map.anchor_id, query, viewer, MAP_LIMITS.exportRows);
  await record(`${format}, ${found.length} of ${total}`);
  const toneOf = await stageTones();
  const contacts = await contactsOfMatches(found);
  const report: NearbyReport = {
    anchor: recordView(anchor),
    centre: { lat: map.centre.lat, lng: map.centre.lng, written: writtenCentre(map.centre) },
    radius_km: map.radius_km,
    refreshed_at: map.refreshed_at,
    generated_at: new Date(),
    rows: found.map((row, index) => ({ ...matchView(row, toneOf), contacts: contacts[index] })),
    total,
  };
  const base64 = format === 'XLSX' ? workbook(report) : (await nearbyPdf(report, NEARBY_NOTES)).toString('base64');
  return { filename: exportFileName('strategic-nearby', anchor.name, format), mime_type: EXPORT_MIME[format], base64, count: report.rows.length, total };
}
