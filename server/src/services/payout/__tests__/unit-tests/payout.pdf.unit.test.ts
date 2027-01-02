import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { capturePdfText, drawnOnce } from '@test/pdf-text';
import { generatePayoutPdf, type PayoutStatementData } from '../../payout.pdf';

const base: PayoutStatementData = {
  statement_type: 'HOST',
  release_id: 'rel_test123',
  statement_date: new Date('2026-06-13T00:00:00Z'),
  pod_title: 'Sunset Pod',
  beneficiary_name: 'Asha Host',
  beneficiary_email: 'asha@x.com',
  business_name: 'Duncit',
  business_address: '1 Test Street',
  business_gstin: '29ABCDE1234F1Z5',
  currency_symbol: '₹',
  lines: [
    { label: 'Total collected', value: 5000, sign: '+' },
    { label: 'Venue bill', value: 1500, sign: '-' },
    { label: 'GST (18%)', value: 630, sign: '-' },
    { label: 'Duncit Taken (70%)', value: 2009, sign: '-' },
    { label: 'Your Payout', value: 861, sign: '=' },
  ],
};

describe('generatePayoutPdf', () => {
  it('renders a host payout statement as a %PDF buffer', async () => {
    const pdf = await generatePayoutPdf(base);
    expect(pdf.length).toBeGreaterThan(500);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('renders a venue payout statement', async () => {
    const pdf = await generatePayoutPdf({
      ...base,
      statement_type: 'VENUE',
      beneficiary_name: 'Sunset Cafe',
      invoice_support_email: 'help@duncit.com',
      invoice_support_phone: '+91 99999 99999',
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('generatePayoutPdf currency', () => {
  // A4 is 595.28pt wide and the statement keeps a 48pt margin on each side.
  const RIGHT_EDGE = 595.28 - 44;
  const drawn = (data: PayoutStatementData) => capturePdfText(() => generatePayoutPdf(data));

  it('prints every amount as INR text, never the ₹ glyph Helvetica cannot draw', async () => {
    const text = await drawn(base);

    expect(text.some((entry) => entry.text.includes('₹'))).toBe(false);
    expect(text.map((entry) => entry.text)).toEqual(
      expect.arrayContaining(['INR 5000.00', '- INR 630.00', '- INR 2009.00', 'INR 861.00'])
    );
  });

  it('says in words which currency the amounts are in', async () => {
    const text = await drawn(base);

    expect(text.filter((entry) => entry.text === 'All amounts are in Indian Rupees (INR).')).toHaveLength(1);
  });

  it('prints no currency line for a symbol it cannot word, and keeps that symbol', async () => {
    const text = await drawn({ ...base, currency_symbol: '$' });

    expect(text.map((entry) => entry.text)).toContain('$861.00');
    expect(text.some((entry) => entry.text.startsWith('All amounts are in'))).toBe(false);
  });

  it('keeps the amount column inside the band, so the figures never touch its end', async () => {
    const text = await drawn(base);
    const header = drawnOnce(text, 'AMOUNT');
    const payout = drawnOnce(text, 'INR 861.00');

    expect(header.x + (header.width ?? 0)).toBeLessThan(RIGHT_EDGE);
    expect(payout.x + (payout.width ?? 0)).toBeLessThan(RIGHT_EDGE);
  });
});

describe('generatePayoutPdf header logo', () => {
  const realFetch = globalThis.fetch;
  const LOGO_URL = 'https://cdn.example/logo.png';
  const asset = (name: string) => fs.readFileSync(path.resolve(__dirname, '../../../_assets', name));
  const png = asset('duncit-mark-white.png');
  const wordmark = asset('duncit-wordmark-white.png');
  const prototype = (PDFDocument as unknown as { prototype: PDFKit.PDFDocument }).prototype;
  /** The bytes of every image pdfkit was asked to draw. */
  const drawn = async (data: PayoutStatementData) => {
    const image = jest.spyOn(prototype, 'image');
    try {
      await generatePayoutPdf(data);
      return image.mock.calls.map((call) => call[0]);
    } finally {
      image.mockRestore();
    }
  };
  const serve = (bytes: Buffer) =>
    jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('embeds the fetched logo instead of the wordmark', async () => {
    const fetchMock = serve(png);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await drawn({ ...base, invoice_logo_url: LOGO_URL })).toEqual([png]);
    expect(fetchMock).toHaveBeenCalledWith(LOGO_URL);
  });

  it('falls back to the Duncit wordmark when the fetched bytes are not an image', async () => {
    const junk = Buffer.from('<html>not a logo</html>');
    globalThis.fetch = serve(junk) as unknown as typeof fetch;

    expect(await drawn({ ...base, invoice_logo_url: LOGO_URL })).toEqual([junk, wordmark]);
  });

  it('falls back to the Duncit wordmark when the logo URL answers non-OK or throws', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    expect(await drawn({ ...base, invoice_logo_url: LOGO_URL })).toEqual([wordmark]);

    globalThis.fetch = jest.fn().mockRejectedValue(new Error('DNS')) as unknown as typeof fetch;
    expect(await drawn({ ...base, invoice_logo_url: LOGO_URL })).toEqual([wordmark]);
  });

  it('does not fetch at all when no logo URL is configured', async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    expect(await drawn(base)).toEqual([wordmark]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('generatePayoutPdf without a GSTIN', () => {
  const texts = async (data: PayoutStatementData) =>
    (await capturePdfText(() => generatePayoutPdf(data))).map((entry) => entry.text);

  it('names no tax invoice until there is a GSTIN, and keeps the admin title once there is', async () => {
    const unregistered = await texts({ ...base, business_gstin: '', title: 'HOST TAX INVOICE' });
    expect(unregistered).toContain('INVOICE');
    expect(unregistered.some((t) => /tax invoice/i.test(t))).toBe(false);

    const registered = await texts({ ...base, title: 'HOST TAX INVOICE' });
    expect(registered).toEqual(expect.arrayContaining(['HOST TAX INVOICE', 'GSTIN: 29ABCDE1234F1Z5']));
  });
});

describe('generatePayoutPdf titles, terms and footer', () => {
  const texts = async (data: PayoutStatementData) =>
    (await capturePdfText(() => generatePayoutPdf(data))).map((entry) => entry.text);

  it('titles a host statement and labels the host as the payee', async () => {
    const text = await texts(base);

    expect(text).toEqual(expect.arrayContaining(['HOST PAYOUT', 'PAYABLE TO · HOST', 'Your Payout']));
  });

  it('titles a venue statement and labels the venue owner as the payee', async () => {
    const text = await texts({ ...base, statement_type: 'VENUE' });

    expect(text).toEqual(expect.arrayContaining(['VENUE PAYOUT', 'PAYABLE TO · VENUE OWNER', 'Your Payout']));
  });

  it('prefers the per-party template title, terms and footer note', async () => {
    const text = await texts({
      ...base,
      title: 'HOST SETTLEMENT',
      invoice_terms: 'Paid within 3 working days.',
      invoice_footer_note: 'Questions? Reply to this mail.',
    });

    expect(text).toEqual(
      expect.arrayContaining(['HOST SETTLEMENT', 'Terms', 'Paid within 3 working days.', 'Questions? Reply to this mail.'])
    );
    expect(text).not.toContain('HOST PAYOUT');
  });

  it('prints the default footer and no terms block when none are configured', async () => {
    const text = await texts(base);

    expect(text).toContain(
      'This payout statement is computer-generated and is shared once your pod completion is approved.'
    );
    expect(text).not.toContain('Terms');
  });

  it('prints just the support email when no phone is set, and skips blank business lines', async () => {
    const text = await texts({
      ...base,
      invoice_support_email: 'help@duncit.com',
      business_address: '',
      business_gstin: '',
    });

    expect(text).toContain('Email: help@duncit.com');
    expect(text.some((t) => t.startsWith('Phone:'))).toBe(false);
    expect(text).not.toContain('1 Test Street');
    expect(text.some((t) => t.startsWith('GSTIN:'))).toBe(false);
  });
});

describe('generatePayoutPdf failure', () => {
  it('rejects instead of hanging when a line amount is missing', async () => {
    const lines = [{ label: 'Total collected', value: undefined as unknown as number, sign: '+' as const }];
    await expect(generatePayoutPdf({ ...base, lines })).rejects.toBeInstanceOf(TypeError);
  });
});
