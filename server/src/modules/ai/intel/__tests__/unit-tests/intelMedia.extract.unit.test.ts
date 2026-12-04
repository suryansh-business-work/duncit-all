/**
 * Text out of an uploaded file. PDFs go through the real pdf-parse on real
 * PDFs (built with pdfkit), so a library upgrade that changes how pages come
 * back fails here instead of in the Media Manager.
 */
import PDFDocument from 'pdfkit';
import { extractDocumentText } from '../../media/intelMedia.extract';
import { openaiChat } from '@services/openai/openai.client';

jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn().mockResolvedValue({ content: 'Read the text in this image.' }) }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));

const chat = openaiChat as jest.Mock;

/** A PDF whose pages hold the given strings; '' makes a page with no text layer. */
function makePdf(pages: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    for (const text of pages) {
      doc.addPage();
      if (text) doc.text(text);
    }
    doc.end();
  });
}

beforeEach(() => jest.clearAllMocks());

describe('extractDocumentText — PDF', () => {
  it('returns each page with its own page number', async () => {
    const out = await extractDocumentText(await makePdf(['Venue terms apply', 'Refunds within 7 days']), 'application/pdf', { ocr: false });
    expect(out.method).toBe('PDF');
    expect(out.warning).toBe('');
    expect(out.pages).toEqual([
      { page: 1, text: 'Venue terms apply' },
      { page: 2, text: 'Refunds within 7 days' },
    ]);
  });

  it('drops blank pages but keeps the real page numbers of the rest', async () => {
    const out = await extractDocumentText(await makePdf(['First', '', 'Third']), 'application/pdf', { ocr: false });
    expect(out.pages).toEqual([
      { page: 1, text: 'First' },
      { page: 3, text: 'Third' },
    ]);
  });

  it('says so when no page has a text layer (a scan)', async () => {
    const out = await extractDocumentText(await makePdf(['', '']), 'application/pdf', { ocr: true });
    expect(out).toEqual({ pages: [], method: 'PDF', warning: 'This PDF has no text layer (a scan?), so nothing could be indexed.' });
  });

  it('rejects a file that is not a PDF instead of returning empty text', async () => {
    await expect(extractDocumentText(Buffer.from('%PDF-1.7 broken'), 'application/pdf', { ocr: false })).rejects.toThrow();
  });
});

describe('extractDocumentText — other types', () => {
  it('reads plain text, Markdown and CSV as one UTF-8 page', async () => {
    for (const mime of ['text/plain', 'text/markdown', 'text/csv', 'text/x-markdown']) {
      const out = await extractDocumentText(Buffer.from('naam,शहर\nA,Lucknow', 'utf8'), mime, { ocr: false });
      expect(out).toEqual({ pages: [{ page: 1, text: 'naam,शहर\nA,Lucknow' }], method: 'TEXT', warning: '' });
    }
  });

  it('does not read images when OCR is switched off', async () => {
    const out = await extractDocumentText(Buffer.from([0x89]), 'image/png', { ocr: false });
    expect(out).toEqual({ pages: [], method: 'NONE', warning: 'Image text extraction is switched off in Settings › Media & Uploads.' });
    expect(chat).not.toHaveBeenCalled();
  });

  it('sends images to the vision model when OCR is on', async () => {
    chat.mockResolvedValue({ ok: true, content: 'MENU\nChai 20' });
    const out = await extractDocumentText(Buffer.from('img'), 'image/jpeg', { ocr: true, visionModel: 'vision-x', userId: 'u1', credentials: null });
    expect(out).toEqual({ pages: [{ page: 1, text: 'MENU\nChai 20' }], method: 'OCR', warning: '' });
    const call = chat.mock.calls[0][0];
    expect(call).toMatchObject({ task: 'intel.ocr', model: 'vision-x', user_id: 'u1', temperature: 0 });
    expect(call.messages[1].content[0].image_url.url).toBe(`data:image/jpeg;base64,${Buffer.from('img').toString('base64')}`);
  });

  it('surfaces the model error when OCR fails', async () => {
    chat.mockResolvedValue({ ok: false, message: 'quota exceeded' });
    await expect(extractDocumentText(Buffer.from('img'), 'image/webp', { ocr: true })).rejects.toThrow('quota exceeded');
  });

  it('stores but does not index any other type', async () => {
    const out = await extractDocumentText(Buffer.from('PK'), 'application/zip', { ocr: true });
    expect(out).toEqual({ pages: [], method: 'NONE', warning: 'Files of type application/zip are stored but not indexed.' });
  });
});
