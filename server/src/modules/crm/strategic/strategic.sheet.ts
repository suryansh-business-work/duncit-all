import { PDF_PALETTE, pdfRowHeight } from '@services/pdf/document';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import type { RecordType } from './strategic.constants';

/**
 * The parts both Strategic reports are drawn with: the band, the map square,
 * the table and the closing notes. The map is drawn from stored coordinates
 * (true to direction and scale around the centre), so it needs no map provider
 * and shows nothing that was not measured.
 */

export const SIDE = 36;
export const BAND = 56;
export const FOOTER_ZONE = 44;
export const MAP_SIZE = 240;
const MAP_MARGIN = 14;
export const MAP_INNER = MAP_SIZE - MAP_MARGIN * 2;
const { accent, ink, muted, line, paper, stripe } = PDF_PALETTE;

/** The same colours the screens use for each type. */
const TYPE_COLOUR: Readonly<Record<RecordType, string>> = { HOST: '#2e7d32', VENUE: '#1565c0', COMMUNITY: '#7b1fa2', CREATOR: '#ad1457', ECOMM: '#ef6c00' };
export const TYPE_NAME: Readonly<Record<RecordType, string>> = { HOST: 'Host', VENUE: 'Venue', COMMUNITY: 'Community', CREATOR: 'Creator', ECOMM: 'Seller' };

export interface Sheet {
  doc: PDFKit.PDFDocument;
  left: number;
  right: number;
  bottom: number;
}

export const sheetOf = (doc: PDFKit.PDFDocument): Sheet => ({ doc, left: SIDE, right: doc.page.width - SIDE, bottom: doc.page.height - FOOTER_ZONE });

export const km = (value: number) => `${value.toFixed(1)} km`;
export const textLines = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join('\n');

export interface MapPoint<T extends RecordType = RecordType> {
  x: number;
  y: number;
  type: T;
}

/** Where each place sits on the map square, the centre in the middle. `reachKm` is what the edge stands for; without one the farthest place sets it. */
export function plotAround<T extends RecordType>(centre: GeoPoint, places: ReadonlyArray<GeoPoint & { type: T }>, size: number, reachKm?: number): { points: MapPoint<T>[]; reach_km: number } {
  const placed = places.map(({ lat, lng, type }) => ({ east: (lng - centre.lng) * 111.32 * Math.cos((centre.lat * Math.PI) / 180), north: (lat - centre.lat) * 110.57, type }));
  const reach_km = reachKm ?? Math.max(0.5, ...placed.map((point) => Math.hypot(point.east, point.north)));
  const scale = size / 2 / reach_km;
  return { points: placed.map(({ east, north, type }) => ({ x: size / 2 + east * scale, y: size / 2 - north * scale, type })), reach_km };
}

export function drawBand({ doc, left, right }: Sheet, title: string): void {
  doc.rect(0, 0, doc.page.width, BAND).fill(accent);
  doc.fillColor(paper).fontSize(16).font('Helvetica-Bold').text(title, left, 20, { width: right - left, lineBreak: false });
}

/** The map square at the top right; returns where it ends. */
export function drawMapSquare({ doc, right }: Sheet, points: readonly MapPoint[], caption: string, types: readonly RecordType[]): number {
  const [x, y] = [right - MAP_SIZE, BAND + 16];
  doc.roundedRect(x, y, MAP_SIZE, MAP_SIZE, 6).strokeColor(line).stroke();
  if (points.length === 0) {
    doc.fillColor(muted).fontSize(9).font('Helvetica').text('No mapped places to draw.', x + MAP_MARGIN, y + MAP_SIZE / 2, { width: MAP_INNER, align: 'center' });
    return y + MAP_SIZE;
  }
  const [left, top] = [x + MAP_MARGIN, y + MAP_MARGIN];
  const centre = { x: left + MAP_INNER / 2, y: top + MAP_INNER / 2 };
  doc.circle(centre.x, centre.y, MAP_INNER / 2).strokeColor(line).stroke();
  for (const point of points) doc.moveTo(centre.x, centre.y).lineTo(left + point.x, top + point.y).strokeColor(line).stroke();
  for (const point of points) doc.circle(left + point.x, top + point.y, 3.5).fill(TYPE_COLOUR[point.type]);
  doc.circle(centre.x, centre.y, 5).fill(accent);
  doc.fillColor(muted).fontSize(7).font('Helvetica').text(caption, x, y + MAP_SIZE + 4, { width: MAP_SIZE, align: 'center' });
  let legend = x;
  for (const type of types) {
    doc.circle(legend + 4, y + MAP_SIZE + 20, 3).fill(TYPE_COLOUR[type]);
    doc.fillColor(muted).text(TYPE_NAME[type], legend + 10, y + MAP_SIZE + 17, { lineBreak: false });
    legend += MAP_SIZE / types.length;
  }
  return y + MAP_SIZE + 30;
}

export interface TableColumn {
  head: string;
  width: number;
}

const columnX = (left: number, columns: readonly TableColumn[], index: number) => left + columns.slice(0, index).reduce((sum, column) => sum + column.width, 0) + 4;

function drawHead({ doc, left, right }: Sheet, columns: readonly TableColumn[], y: number): number {
  doc.rect(left, y, right - left, 18).fill(accent);
  doc.fillColor(paper).fontSize(7.5).font('Helvetica-Bold');
  columns.forEach(({ head, width }, index) => doc.text(head, columnX(left, columns, index), y + 6, { width: width - 8, lineBreak: false }));
  return y + 22;
}

/** Rows of plain text under a heading that repeats on every page; returns where the table ends. */
export function drawTable(sheet: Sheet, columns: readonly TableColumn[], rows: ReadonlyArray<readonly string[]>, start: number): number {
  const { doc, left, right, bottom } = sheet;
  let y = drawHead(sheet, columns, start);
  rows.forEach((cells, index) => {
    doc.fontSize(7.5).font('Helvetica');
    const height = pdfRowHeight(doc, cells.map((text, column) => ({ text, width: columns[column].width - 8 }))) + 8;
    if (y + height > bottom) {
      doc.addPage();
      y = drawHead(sheet, columns, 30);
    }
    if (index % 2 === 1) doc.rect(left, y - 3, right - left, height).fill(stripe);
    doc.fillColor(ink).fontSize(7.5).font('Helvetica');
    cells.forEach((text, column) => doc.text(text, columnX(left, columns, column), y, { width: columns[column].width - 8 }));
    y += height;
  });
  return y;
}

/** A short list of things true of the whole report, under its own heading. */
export function drawNotes({ doc, left, right, bottom }: Sheet, notes: readonly string[], start: number): void {
  let y = start + 14;
  if (y + 24 + notes.length * 14 > bottom) {
    doc.addPage();
    y = 36;
  }
  doc.fillColor(ink).fontSize(9).font('Helvetica-Bold').text('Limitations', left, y);
  doc.fillColor(muted).fontSize(8).font('Helvetica');
  for (const text of notes) doc.text(text, left, doc.y + 3, { width: right - left });
}
