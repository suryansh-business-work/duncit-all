/**
 * The layout every money document shares: its theme is the design tokens, and
 * nothing it draws may run into the next thing or off the page.
 */
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { capturePdfText, drawnOnce } from '@test/pdf-text';
import { PDF_PALETTE } from '../../document';
import {
  A4_PAGE,
  PAGE_TOP,
  WORDMARK_RED,
  WORDMARK_WHITE,
  drawBand,
  drawCard,
  drawDocFooters,
  drawNote,
  drawNoteBlock,
  drawParties,
  drawTable,
  drawTerms,
  drawTotals,
  ensureRoom,
  fitText,
  moneyFormat,
  sheetOf,
  supportLine,
  type Sheet,
} from '../../money-layout';

const prototype = (PDFDocument as unknown as { prototype: PDFKit.PDFDocument }).prototype;

/** What one drawing run put on the page, with the pages it ended on. */
async function draw(run: (sheet: Sheet) => void) {
  let pages = 0;
  const text = await capturePdfText(() => {
    const doc = new PDFDocument(A4_PAGE);
    run(sheetOf(doc));
    pages = doc.bufferedPageRange().count;
    doc.end();
  });
  return { text, pages };
}

const LONG = 'A very long partner name that cannot possibly fit on one line of a narrow column '.repeat(3).trim();

describe('the document theme', () => {
  const tokens = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../../../../../packages/auth-tokens/tokens.json'), 'utf8')
  );

  it('is the design tokens, colour for colour', () => {
    expect(PDF_PALETTE).toEqual({
      accent: tokens.light.brand,
      accentSoft: tokens.brand['50'],
      accentLine: tokens.brand['200'],
      ink: tokens.neutral['900'],
      muted: tokens.neutral['500'],
      line: tokens.neutral['200'],
      stripe: tokens.neutral['50'],
      success: tokens.semantic.success,
      paper: tokens.light.surface,
    });
  });

  it('ships the Duncit wordmark in both colours', () => {
    expect(WORDMARK_WHITE?.subarray(1, 4).toString()).toBe('PNG');
    expect(WORDMARK_RED?.subarray(1, 4).toString()).toBe('PNG');
  });
});

describe('small helpers', () => {
  it('formats money with a symbol the built-in fonts can draw', () => {
    expect(moneyFormat('₹')(12.5)).toBe('INR 12.50');
    expect(moneyFormat('$')(0)).toBe('$0.00');
  });

  it('lists only the support contacts that exist', () => {
    expect(supportLine('a@b.co', '123')).toBe('Email: a@b.co   ·   Phone: 123');
    expect(supportLine('', '123')).toBe('Phone: 123');
    expect(supportLine()).toBe('');
  });

  it('cuts a text to one line only when it does not fit', () => {
    const doc = new PDFDocument(A4_PAGE).font('Helvetica').fontSize(10);
    expect(fitText(doc, 'Short', 100)).toBe('Short');
    const cut = fitText(doc, LONG, 100);
    expect(cut.endsWith('...')).toBe(true);
    expect(doc.widthOfString(cut)).toBeLessThanOrEqual(100);
    // Too narrow for even one letter.
    expect(fitText(doc, 'Wide', 1)).toBe('...');
  });

  it('opens a new page only when what follows does not fit', () => {
    const doc = new PDFDocument(A4_PAGE);
    const sheet = sheetOf(doc);
    expect(ensureRoom(sheet, 100, 50)).toBe(100);
    expect(ensureRoom(sheet, sheet.bottom - 10, 50)).toBe(PAGE_TOP);
    expect(doc.bufferedPageRange().count).toBe(2);
    doc.end();
  });
});

describe('drawBand', () => {
  it('shrinks a long title to fit its half, and cuts one that still cannot', async () => {
    const sheetWidth = (595.28 - 88) / 2;
    const { text } = await draw((sheet) => {
      drawBand(sheet, { title: 'VENUE PAYOUT SETTLEMENT STATEMENT', brandName: 'Duncit' });
      drawBand(sheet, { title: LONG, brandName: 'Duncit' });
    });
    expect(text[0].text).toBe('VENUE PAYOUT SETTLEMENT STATEMENT');
    expect(text[1].text.endsWith('...')).toBe(true);
    expect(text[1].width).toBe(sheetWidth);
  });

  it("heads a partner's own bill with its name, cut to the room beside the title", async () => {
    const { text } = await draw((sheet) => drawBand(sheet, { title: 'INVOICE', brandName: LONG, partner: true }));
    expect(text.map((entry) => entry.text)[1].endsWith('...')).toBe(true);
  });
});

describe('measured blocks', () => {
  it('pushes the meta rows down by what a wrapped value takes', async () => {
    const { text } = await draw((sheet) => {
      drawParties(sheet, { label: 'FROM', name: 'Duncit', lines: ['', 'Lucknow'] }, [['Pod', LONG], ['Date', 'today']], 100);
    });
    expect(drawnOnce(text, 'today').y).toBeGreaterThan(drawnOnce(text, LONG).y + 20);
    expect(text.some((entry) => entry.text === '')).toBe(false);
  });

  it('keeps every line of a card inside it, below a name that wraps', async () => {
    let bottom = 0;
    const { text } = await draw((sheet) => {
      bottom = drawCard(
        sheet,
        { label: 'BILL TO', name: LONG, lines: [{ text: LONG, bold: true }, { text: '' }, { text: 'last line' }] },
        100
      );
    });
    const name = text.find((entry) => entry.text === LONG);
    const last = drawnOnce(text, 'last line');
    expect(last.y).toBeGreaterThan((name?.y ?? 0) + 40);
    expect(bottom).toBeGreaterThan(last.y + 9);
  });

  it('moves a card that would cross the foot of the page onto the next one', async () => {
    const { pages, text } = await draw((sheet) => {
      drawCard(sheet, { label: 'X', name: 'n', lines: [] }, sheet.bottom - 10);
    });
    expect(pages).toBe(2);
    expect(drawnOnce(text, 'X').y).toBe(PAGE_TOP + 10);
  });

  it('wraps a long totals label without running into the next row', async () => {
    const { text } = await draw((sheet) => {
      drawTotals(sheet, [{ label: LONG, value: '1' }, { label: 'next', value: '2', strong: true }], 100);
    });
    expect(drawnOnce(text, 'next').y).toBeGreaterThan(drawnOnce(text, LONG).y + 20);
  });

  it('prints terms under their heading, and nothing when there are none', async () => {
    const { text } = await draw((sheet) => {
      expect(drawTerms(sheet, undefined, 100)).toBe(100);
      drawTerms(sheet, 'Be kind.', 100);
    });
    expect(text.map((entry) => entry.text)).toEqual(['Terms', 'Be kind.']);
  });

  it('moves a note that does not fit to the next page', async () => {
    const { pages } = await draw((sheet) => drawNote(sheet, LONG, sheet.bottom - 5));
    expect(pages).toBe(2);
  });
});

describe('drawNoteBlock', () => {
  const notes = [{ text: 'first' }, { text: 'second', space: 6, style: { bold: true, size: 8 } }];

  it('draws the notes one under the other where they fit', async () => {
    const { pages, text } = await draw((sheet) => {
      drawNoteBlock(sheet, notes, 100);
    });
    expect(pages).toBe(1);
    expect(drawnOnce(text, 'first').y).toBe(100);
    expect(drawnOnce(text, 'second').y).toBeGreaterThan(100 + 9 + 6);
  });

  it('moves the whole block when only its last note would not fit', async () => {
    const { pages, text } = await draw((sheet) => {
      drawNoteBlock(sheet, notes, sheet.bottom - 20);
    });
    expect(pages).toBe(2);
    expect(drawnOnce(text, 'first').y).toBe(PAGE_TOP);
  });

  it('counts the room reserved for what follows the notes', async () => {
    const { pages, text } = await draw((sheet) => {
      drawNoteBlock(sheet, notes, sheet.bottom - 50, 24);
    });
    expect(pages).toBe(2);
    expect(drawnOnce(text, 'first').y).toBe(PAGE_TOP);
  });
});

describe('drawTable', () => {
  const columns = [{ head: 'ITEM' }, { head: 'AMOUNT', width: 80, align: 'right' as const }];
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ cells: [`Row ${i}`, { text: `${i}`, bold: true }] }));

  it('repeats the head, and the continued line, on every page it runs onto', async () => {
    const { pages, text } = await draw((sheet) => drawTable(sheet, { columns, rows: rows(80), continued: 'carried on' }, 100));
    expect(pages).toBeGreaterThanOrEqual(3);
    expect(text.filter((entry) => entry.text === 'ITEM')).toHaveLength(pages);
    expect(text.filter((entry) => entry.text === 'carried on')).toHaveLength(pages - 1);
    for (let i = 0; i < 80; i += 1) drawnOnce(text, `Row ${i}`);
  });

  it('repeats the head without a continued line when none is given', async () => {
    const { pages, text } = await draw((sheet) => drawTable(sheet, { columns, rows: rows(60), tone: 'soft' }, 100));
    expect(text.filter((entry) => entry.text === 'ITEM')).toHaveLength(pages);
    expect(text.filter((entry) => entry.text === 'ITEM')[1].y).toBe(PAGE_TOP + 8);
  });

  it('starts on a new page when not even one row would fit', async () => {
    const { pages } = await draw((sheet) => drawTable(sheet, { columns, rows: rows(1) }, sheet.bottom - 10));
    expect(pages).toBe(2);
  });

  it('puts a second line under the first, and grows the row by both', async () => {
    const { text } = await draw((sheet) =>
      drawTable(sheet, { columns, rows: [{ cells: [{ text: LONG, sub: 'ref 1' }, ''] }, { cells: ['next', ''] }] }, 100)
    );
    const sub = drawnOnce(text, 'ref 1');
    expect(sub.y).toBeGreaterThan(drawnOnce(text, LONG).y + 10);
    expect(drawnOnce(text, 'next').y).toBeGreaterThan(sub.y + 8);
    // An empty cell draws nothing at all.
    expect(text.some((entry) => entry.text === '')).toBe(false);
  });

  it('gives every first cell room for a thumbnail once any row has one', async () => {
    const image = jest.spyOn(prototype, 'image');
    const { text } = await draw((sheet) =>
      drawTable(sheet, { columns, rows: [{ cells: ['with', '1'], thumb: { label: 'with' } }, { cells: ['without', '2'] }] }, 100)
    );
    expect(drawnOnce(text, 'with').x).toBe(44 + 8 + 46);
    expect(drawnOnce(text, 'without').x).toBe(44 + 8 + 46);
    // No photo: the initial tile, not an image.
    expect(drawnOnce(text, 'W').x).toBe(44 + 8);
    expect(image).not.toHaveBeenCalled();
    image.mockRestore();
  });
});

describe('drawDocFooters', () => {
  it('numbers only the pages of this document, and cuts a note that is too long', async () => {
    const { text } = await draw((sheet) => {
      sheet.doc.addPage(A4_PAGE);
      sheet.doc.addPage(A4_PAGE);
      drawDocFooters(sheet, LONG, { from: 1 });
    });
    expect(text.map((entry) => entry.text).filter((t) => t.startsWith('Page'))).toEqual(['Page 1 of 2', 'Page 2 of 2']);
    expect(text[0].text.endsWith('...')).toBe(true);
  });
});
