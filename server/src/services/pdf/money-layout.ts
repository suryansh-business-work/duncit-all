import fs from 'node:fs';
import path from 'node:path';
import { PDF_PALETTE, drawPdfFooters, pdfCurrency, pdfRowHeight } from './document';
import { drawPdfThumb, PDF_THUMB_GAP, PDF_THUMB_SIZE } from './thumbnail';

/**
 * The one page layout of every money document: a brand band with the Duncit
 * wordmark, the issuer beside the document's facts, a card for the other
 * party, a table that carries on over pages, a totals block and a page footer.
 *
 * Everything is measured before it is drawn, so a long name wraps and pushes
 * what follows down instead of running into it. Documents are A4 and must be
 * opened with A4_PAGE (buffered, for "Page x of y").
 */
export const A4_PAGE = { size: 'A4' as const, margin: 0, bufferPages: true };

const SIDE = 44;
const BAND = 84;
const FOOTER_ZONE = 52;
/** Where content starts on a continuation page. */
export const PAGE_TOP = 44;
const CELL_PAD = 8;
const COLUMN_GAP = 8;
const HEAD_HEIGHT = 24;
const { accent, accentSoft, accentLine, ink, muted, line, stripe, paper } = PDF_PALETTE;

const asset = (name: string): Buffer | null => {
  try {
    return fs.readFileSync(path.resolve(__dirname, '../_assets', name));
  } catch {
    return null;
  }
};
/** The Duncit wordmark, white for the brand band and red for plain paper. */
export const WORDMARK_WHITE = asset('duncit-wordmark-white.png');
export const WORDMARK_RED = asset('duncit-wordmark-red.png');

export interface Sheet {
  doc: PDFKit.PDFDocument;
  left: number;
  right: number;
  /** Nothing is drawn below this; the footer lives under it. */
  bottom: number;
}

export const sheetOf = (doc: PDFKit.PDFDocument): Sheet => ({
  doc,
  left: SIDE,
  right: doc.page.width - SIDE,
  bottom: doc.page.height - FOOTER_ZONE,
});

/** An amount in the admin's currency, as the built-in fonts can draw it. */
export const moneyFormat = (symbol: string) => {
  const currency = pdfCurrency(symbol);
  return (amount: number) => `${currency}${amount.toFixed(2)}`;
};

export const supportLine = (email?: string, phone?: string): string =>
  [email ? `Email: ${email}` : '', phone ? `Phone: ${phone}` : ''].filter(Boolean).join('   ·   ');

/** `y`, or the top of a new page when `needed` points do not fit under it. */
export function ensureRoom(sheet: Sheet, y: number, needed: number): number {
  if (y + needed <= sheet.bottom) return y;
  sheet.doc.addPage(A4_PAGE);
  return PAGE_TOP;
}

/** `text` cut to fit one line of `width` in the current font. */
export function fitText(doc: PDFKit.PDFDocument, text: string, width: number): string {
  if (doc.widthOfString(text) <= width) return text;
  let cut = text;
  while (cut && doc.widthOfString(`${cut}...`) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

export interface BandOptions {
  title: string;
  /** Printed when there is no logo to draw, or as the heading of a partner's own bill. */
  brandName: string;
  /** The logo set in Finance. Absent or unreadable: the bundled Duncit wordmark. */
  logo?: Buffer | null;
  /** A partner's own bill is headed by its name, never by our logo. */
  partner?: boolean;
}

const LOGO_BOX = { width: 150, height: 36 };

function drawLogo(doc: PDFKit.PDFDocument, logos: ReadonlyArray<Buffer | null | undefined>): boolean {
  for (const logo of logos) {
    if (!logo) continue;
    try {
      doc.image(logo, SIDE, (BAND - LOGO_BOX.height) / 2, { fit: [LOGO_BOX.width, LOGO_BOX.height], valign: 'center' });
      return true;
    } catch {
      // Bytes pdfkit cannot decode: try the next one.
    }
  }
  return false;
}

/** The title at the band's right edge, shrunk to fit half the page. Returns the width it took. */
function drawTitle({ doc, left, right }: Sheet, title: string): number {
  const half = (right - left) / 2;
  let size = 20;
  doc.font('Helvetica-Bold').fontSize(size);
  while (size > 11 && doc.widthOfString(title) > half) doc.fontSize((size -= 1));
  const text = fitText(doc, title, half);
  const width = doc.widthOfString(text);
  doc.fillColor(paper).text(text, left + half, BAND / 2 - size / 2 + 1, { width: half, align: 'right' });
  return width;
}

/** The brand band across the top of the first page. Returns the y below it. */
export function drawBand(sheet: Sheet, { title, brandName, logo, partner = false }: BandOptions): number {
  const { doc, left, right } = sheet;
  doc.rect(0, 0, doc.page.width, BAND).fill(accent);
  const titleWidth = drawTitle(sheet, title);
  if (partner || !drawLogo(doc, [logo, WORDMARK_WHITE])) {
    doc.font('Helvetica-Bold').fontSize(20).fillColor(paper);
    doc.text(fitText(doc, brandName, right - left - titleWidth - 16), left, BAND / 2 - 9, { lineBreak: false });
  }
  return BAND + 20;
}

export interface Party {
  label: string;
  name: string;
  /** Points. A seller's name must be as large as the platform's. */
  nameSize?: number;
  lines: string[];
}

const ISSUER_WIDTH = 256;
const META_X = 282;
const META_LABEL = 86;

function drawIssuer(doc: PDFKit.PDFDocument, party: Party, x: number, top: number): number {
  doc.fillColor(muted).font('Helvetica-Bold').fontSize(8).text(party.label, x, top, { width: ISSUER_WIDTH });
  let y = doc.y + 3;
  doc.fillColor(ink).fontSize(party.nameSize ?? 12).text(party.name, x, y, { width: ISSUER_WIDTH });
  y = doc.y + 3;
  doc.fillColor(muted).font('Helvetica').fontSize(9);
  for (const text of party.lines.filter(Boolean)) {
    doc.text(text, x, y, { width: ISSUER_WIDTH });
    y = doc.y + 2;
  }
  return y;
}

/** The issuer on the left, the document's facts on the right. Returns the y below both. */
export function drawParties(sheet: Sheet, issuer: Party, meta: ReadonlyArray<readonly [string, string]>, top: number): number {
  const { doc, left, right } = sheet;
  const leftBottom = drawIssuer(doc, issuer, left, top);
  const labelX = left + META_X;
  const valueX = labelX + META_LABEL;
  const width = right - valueX;
  let y = top;
  for (const [label, value] of meta) {
    doc.fillColor(muted).font('Helvetica').fontSize(9).text(label, labelX, y, { width: META_LABEL });
    doc.fillColor(ink).font('Helvetica-Bold').fontSize(9.5);
    const height = doc.heightOfString(value, { width });
    doc.text(value, valueX, y, { width, align: 'right' });
    y += height + 5;
  }
  return Math.max(leftBottom, y);
}

export interface CardLine {
  text: string;
  bold?: boolean;
}

export interface Card {
  label: string;
  name: string;
  lines: ReadonlyArray<CardLine>;
  /** Figures at the card's right edge, such as a statement's balances. */
  aside?: ReadonlyArray<{ label: string; value: string; strong?: boolean }>;
}

const CARD_PAD = 14;
const ASIDE_WIDTH = 210;

function drawAside(sheet: Sheet, rows: NonNullable<Card['aside']>, top: number): void {
  const { doc, right } = sheet;
  const x = right - CARD_PAD - ASIDE_WIDTH;
  let y = top;
  for (const row of rows) {
    doc.fillColor(muted).font('Helvetica').fontSize(9).text(row.label, x, y + 2, { width: 100 });
    doc
      .fillColor(row.strong ? accent : ink)
      .font('Helvetica-Bold')
      .fontSize(row.strong ? 12 : 10)
      .text(row.value, x + 100, y, { width: ASIDE_WIDTH - 100, align: 'right' });
    y += 19;
  }
}

/** The soft card naming the other party. Returns the y below it. */
export function drawCard(sheet: Sheet, card: Card, top: number): number {
  const { doc, left, right } = sheet;
  const width = right - left - CARD_PAD * 2 - (card.aside ? ASIDE_WIDTH + 12 : 0);
  const lines = card.lines.filter((entry) => entry.text);
  const font = (entry: CardLine) => doc.font(entry.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
  doc.font('Helvetica-Bold').fontSize(11.5);
  const nameHeight = doc.heightOfString(card.name, { width });
  const linesHeight = lines.reduce((sum, entry) => sum + font(entry).heightOfString(entry.text, { width }) + 3, 0);
  const height = 10 + 14 + nameHeight + 4 + linesHeight + 9;
  const y0 = ensureRoom(sheet, top, height);
  doc.roundedRect(left, y0, right - left, height, 10).fill(accentSoft);
  doc.fillColor(accent).font('Helvetica-Bold').fontSize(8).text(card.label, left + CARD_PAD, y0 + 10, { width });
  doc.fillColor(ink).fontSize(11.5).text(card.name, left + CARD_PAD, y0 + 24, { width });
  let y = y0 + 24 + nameHeight + 4;
  for (const entry of lines) {
    font(entry).fillColor(entry.bold ? ink : muted);
    const lineHeight = doc.heightOfString(entry.text, { width });
    doc.text(entry.text, left + CARD_PAD, y, { width });
    y += lineHeight + 3;
  }
  if (card.aside) drawAside(sheet, card.aside, y0 + 14);
  return y0 + height;
}

export interface Column {
  head: string;
  /** Absent: the one column that takes the width the others leave. */
  width?: number;
  align?: 'left' | 'right';
}

export interface Cell {
  text: string;
  /** A second, smaller line under the first. */
  sub?: string;
  bold?: boolean;
}

export interface TableRow {
  cells: ReadonlyArray<Cell | string>;
  /** A photo beside the first cell; its label gives the initial tile when there is no photo. */
  thumb?: { photo?: Buffer; label: string };
}

export interface Table {
  columns: ReadonlyArray<Column>;
  rows: ReadonlyArray<TableRow>;
  /** solid: the brand head. soft: the outlined head of a block set apart. */
  tone?: 'solid' | 'soft';
  /** Printed above the repeated head on every page the table runs onto. */
  continued?: string;
}

interface Box {
  x: number;
  width: number;
  align: 'left' | 'right';
}

function columnBoxes({ left, right }: Sheet, columns: ReadonlyArray<Column>): Box[] {
  const fixed = columns.reduce((sum, column) => sum + (column.width ?? 0), 0);
  const flex = right - left - CELL_PAD * 2 - COLUMN_GAP * (columns.length - 1) - fixed;
  let x = left + CELL_PAD;
  return columns.map((column) => {
    const box = { x, width: column.width ?? flex, align: column.align ?? 'left' };
    x += box.width + COLUMN_GAP;
    return box;
  });
}

function drawHead(sheet: Sheet, table: Table, boxes: Box[], y: number): number {
  const { doc, left, right } = sheet;
  const band = doc.roundedRect(left, y, right - left, HEAD_HEIGHT, 6);
  if (table.tone === 'soft') band.fillAndStroke(accentSoft, accentLine);
  else band.fill(accent);
  doc.fillColor(table.tone === 'soft' ? accent : paper).font('Helvetica-Bold').fontSize(8.5);
  table.columns.forEach((column, index) => {
    const { x, width, align } = boxes[index];
    doc.text(column.head, x, y + 8, { width, align, lineBreak: false });
  });
  return y + HEAD_HEIGHT + 6;
}

const cellOf = (cell: Cell | string): Cell => (typeof cell === 'string' ? { text: cell } : cell);

function measureCell(doc: PDFKit.PDFDocument, cell: Cell, width: number): { text: number; sub: number } {
  doc.font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5);
  const text = pdfRowHeight(doc, [{ text: cell.text, width }]);
  doc.font('Helvetica').fontSize(7.5);
  const sub = cell.sub ? pdfRowHeight(doc, [{ text: cell.sub, width }]) + 2 : 0;
  return { text, sub };
}

function drawCell(doc: PDFKit.PDFDocument, cell: Cell, box: Box, y: number, textHeight: number): void {
  const { x, width, align } = box;
  doc.fillColor(ink).font(cell.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5);
  if (cell.text) doc.text(cell.text, x, y, { width, align });
  if (cell.sub) doc.fillColor(muted).font('Helvetica').fontSize(7.5).text(cell.sub, x, y + textHeight + 2, { width, align });
}

/** A table that repeats its head on every page it runs onto. Returns the y below the last row. */
export function drawTable(sheet: Sheet, table: Table, top: number): number {
  const { doc, left, right } = sheet;
  const boxes = columnBoxes(sheet, table.columns);
  const shift = table.rows.some((row) => row.thumb) ? PDF_THUMB_SIZE + PDF_THUMB_GAP : 0;
  const first = { ...boxes[0], x: boxes[0].x + shift, width: boxes[0].width - shift };
  const cellBoxes = [first, ...boxes.slice(1)];
  let y = drawHead(sheet, table, boxes, ensureRoom(sheet, top, HEAD_HEIGHT + 40));
  table.rows.forEach((row, index) => {
    const cells = row.cells.map(cellOf);
    const sizes = cells.map((cell, i) => measureCell(doc, cell, cellBoxes[i].width));
    const textHeight = Math.max(...sizes.map((size) => size.text + size.sub));
    const height = shift ? Math.max(textHeight, PDF_THUMB_SIZE) : textHeight;
    if (y + height + 8 > sheet.bottom) {
      doc.addPage(A4_PAGE);
      let headY = PAGE_TOP;
      if (table.continued) {
        doc.fillColor(muted).font('Helvetica').fontSize(8.5);
        doc.text(fitText(doc, table.continued, right - left), left, headY - 14, { lineBreak: false });
        headY += 6;
      }
      y = drawHead(sheet, table, boxes, headY);
    }
    if (index % 2 === 1) doc.rect(left, y - 3, right - left, height + 9).fill(stripe);
    if (row.thumb) drawPdfThumb(doc, row.thumb.photo, row.thumb.label, boxes[0].x, y + (height - PDF_THUMB_SIZE) / 2);
    const textY = y + (height - textHeight) / 2;
    cells.forEach((cell, i) => drawCell(doc, cell, cellBoxes[i], textY, sizes[i].text));
    y += height + 9;
    doc.moveTo(left, y - 3).lineTo(right, y - 3).lineWidth(1).strokeColor(line).stroke();
  });
  return y;
}

export interface TotalRow {
  label: string;
  value: string;
  strong?: boolean;
}

const VALUE_WIDTH = 130;
const STRONG_WIDTH = 300;

const totalFont = (doc: PDFKit.PDFDocument, strong?: boolean) =>
  doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 12.5 : 10);

function totalHeight(doc: PDFKit.PDFDocument, row: TotalRow, labelWidth: number): number {
  totalFont(doc, row.strong);
  return Math.max(doc.heightOfString(row.label, { width: labelWidth }), doc.heightOfString(row.value, { width: VALUE_WIDTH }));
}

/** The totals, right aligned under the amount column and kept on one page. Returns the y below them. */
export function drawTotals(sheet: Sheet, rows: ReadonlyArray<TotalRow>, top: number): number {
  const { doc, left, right } = sheet;
  const valueX = right - CELL_PAD - VALUE_WIDTH;
  const labelWidth = valueX - 12 - left;
  const needed = rows.reduce((sum, row) => sum + totalHeight(doc, row, labelWidth) + (row.strong ? 16 : 6), 0);
  let y = ensureRoom(sheet, top, needed);
  for (const row of rows) {
    const height = totalHeight(doc, row, labelWidth);
    if (row.strong) {
      doc.roundedRect(right - STRONG_WIDTH, y, STRONG_WIDTH, height + 14, 8).fill(accentSoft);
      y += 8;
    }
    totalFont(doc, row.strong).fillColor(row.strong ? ink : muted);
    doc.text(row.label, left, y, { width: labelWidth, align: 'right' });
    doc.fillColor(row.strong ? accent : ink).text(row.value, valueX, y, { width: VALUE_WIDTH, align: 'right' });
    y += height + (row.strong ? 8 : 6);
  }
  return y;
}

export interface NoteStyle {
  size?: number;
  bold?: boolean;
  color?: string;
  align?: 'left' | 'right' | 'center';
  /** Space left under the note. */
  gap?: number;
}

/** A paragraph across the page, moved whole to the next page when it does not fit. Returns the y below it. */
export function drawNote(sheet: Sheet, text: string, top: number, style: NoteStyle = {}): number {
  const { doc, left, right } = sheet;
  const { size = 9, bold = false, color = muted, align = 'left', gap = 4 } = style;
  const font = () => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
  const width = right - left;
  const height = font().heightOfString(text, { width });
  const y = ensureRoom(sheet, top, height);
  font().fillColor(color).text(text, left, y, { width, align });
  return y + height + gap;
}

export interface Note {
  text: string;
  style?: NoteStyle;
  /** Extra space above this one. */
  space?: number;
}

/**
 * Notes that read as one block: all of them move to the next page when they do
 * not all fit, along with `reserve` points for what is drawn straight after.
 */
export function drawNoteBlock(sheet: Sheet, notes: ReadonlyArray<Note>, top: number, reserve = 0): number {
  const { doc, left, right } = sheet;
  const heightOf = ({ text, style = {}, space = 0 }: Note) => {
    doc.font(style.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(style.size ?? 9);
    return space + doc.heightOfString(text, { width: right - left }) + (style.gap ?? 4);
  };
  let y = ensureRoom(sheet, top, notes.reduce((sum, note) => sum + heightOf(note), reserve));
  for (const note of notes) y = drawNote(sheet, note.text, y + (note.space ?? 0), note.style);
  return y;
}

/** The admin's terms under their own heading, when there are any. */
export function drawTerms(sheet: Sheet, terms: string | undefined, top: number): number {
  if (!terms) return top;
  const y = drawNote(sheet, 'Terms', ensureRoom(sheet, top + 8, 40), { size: 8.5, bold: true, color: ink, gap: 2 });
  return drawNote(sheet, terms, y, { size: 8 });
}

/** The footer of every page: who and which document, and "Page x of y". */
export function drawDocFooters(sheet: Sheet, note: string, options: { support?: string; from?: number } = {}): void {
  const { doc, left, right } = sheet;
  doc.font('Helvetica').fontSize(8);
  drawPdfFooters(doc, {
    left,
    right,
    zone: FOOTER_ZONE - 6,
    note: fitText(doc, note, right - left - 90),
    ...options,
  });
}
