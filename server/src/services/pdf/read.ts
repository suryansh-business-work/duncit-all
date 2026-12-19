import { PDFParse } from 'pdf-parse';

/** The text layer of a PDF, page by page. A scanned page comes back empty. Throws when the file is not a readable PDF. */
export async function pdfPages(buffer: Buffer): Promise<Array<{ page: number; text: string }>> {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.pages.map((p) => ({ page: p.num, text: p.text }));
  } finally {
    await parser.destroy();
  }
}
