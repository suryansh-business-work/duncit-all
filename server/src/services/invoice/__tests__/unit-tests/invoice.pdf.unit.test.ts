import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  INVOICE_PAGE,
  drawInvoice,
  generateInvoicePdf,
  invoiceLogo,
  type InvoiceData,
} from '@services/invoice/invoice.pdf';
import { capturePdfText, drawnOnce, helveticaHeight } from '@test/pdf-text';

const base: InvoiceData = {
  invoice_no: 'DUN/2627/000001',
  invoice_date: new Date('2026-07-04T10:00:00Z'),
  customer_name: 'Riya Sharma',
  customer_email: 'riya@x.com',
  customer_phone: '+91 9876543210',
  business_name: 'Duncit',
  business_address: '1 HQ Road, Pune',
  business_gstin: '27AAAAA0000A1Z5',
  currency_symbol: '₹',
  items: [{ description: 'Pod booking · Sunset Pod', qty: 1, unit_price: 847.46, amount: 847.46 }],
  subtotal: 847.46,
  gst_amount: 152.54,
  gst_pct: 18,
  total: 1000,
  payment_id: 'pay_abc',
  payment_method: 'Razorpay',
};

const isPdf = (b: Buffer) => b.length > 800 && b.subarray(0, 5).toString() === '%PDF-';

describe('generateInvoicePdf bill-to block', () => {
  it('renders a full bill-to with GSTIN + billing email + multi-line address', async () => {
    const pdf = await generateInvoicePdf({
      ...base,
      customer_billing_email: 'accounts@company.com',
      customer_gstin: '27ABCDE1234F1Z5',
      customer_address_lines: ['12 MG Road', 'Flat 4B, Near Metro', 'Pune, Maharashtra - 411001', 'India'],
    });
    expect(isPdf(pdf)).toBe(true);
  });

  it('still renders when no address lines / GSTIN are provided (legacy)', async () => {
    const pdf = await generateInvoicePdf(base);
    expect(isPdf(pdf)).toBe(true);
  });

  it('renders with an empty items list and no contact', async () => {
    const pdf = await generateInvoicePdf({
      ...base,
      customer_phone: undefined,
      customer_email: '',
      items: [],
      customer_address_lines: ['  ', 'Only Line'],
    });
    expect(isPdf(pdf)).toBe(true);
  });
});

/** Draw the invoice onto a fresh page and record every string handed to pdfkit. */
const drawn = (data: InvoiceData) =>
  capturePdfText(() => {
    const doc = new PDFDocument(INVOICE_PAGE);
    drawInvoice(doc, data, null);
    doc.end();
  });

// A4 is 595.28pt wide and every money document keeps a 44pt margin on each side.
const RIGHT_EDGE = 595.28 - 44;
// What the description column is left once qty, price, amount and the gaps are taken out.
const DESC_WIDTH = 595.28 - 88 - 16 - (32 + 82 + 90) - 3 * 8;
const LONG_DESC =
  'Pod booking · Sunday sunset board games meetup at the riverside cafe, with snacks, ' +
  'two rounds of Catan and a long table reserved for the whole group until late';

describe('generateInvoicePdf currency', () => {
  it('prints rupee amounts as INR text, never the ₹ glyph Helvetica cannot draw', async () => {
    const text = await drawn(base);

    expect(text.some((entry) => entry.text.includes('₹'))).toBe(false);
    expect(text.map((entry) => entry.text)).toEqual(
      expect.arrayContaining(['INR 847.46', 'INR 76.27', 'INR 1000.00'])
    );
  });

  it('says in words which currency the amounts are in', async () => {
    const text = await drawn(base);

    expect(text.filter((entry) => entry.text === 'All amounts are in Indian Rupees (INR).')).toHaveLength(1);
  });

  it('keeps a drawable symbol as it is, and prints no currency line it cannot word', async () => {
    const text = await drawn({ ...base, currency_symbol: '$' });

    expect(text.map((entry) => entry.text)).toContain('$1000.00');
    expect(text.some((entry) => entry.text.startsWith('All amounts are in'))).toBe(false);
  });

  it('keeps the money column and the totals inside the header band', async () => {
    const text = await drawn(base);
    const amountHeader = drawnOnce(text, 'AMOUNT');
    const total = drawnOnce(text, 'INR 1000.00');

    expect(amountHeader.x + (amountHeader.width ?? 0)).toBeLessThan(RIGHT_EDGE);
    // Totals share the AMOUNT column's right edge, so they line up under it.
    expect(total.x + (total.width ?? 0)).toBe(amountHeader.x + (amountHeader.width ?? 0));
  });
});

describe('generateInvoicePdf line items', () => {
  const twoItems = (firstDescription: string): InvoiceData => ({
    ...base,
    items: [
      { description: firstDescription, qty: 1, unit_price: 500, amount: 500 },
      { description: 'Second item', qty: 2, unit_price: 250, amount: 500 },
    ],
  });

  it('pushes the next row down by exactly the extra lines a wrapped description takes', async () => {
    const short = drawnOnce(await drawn(twoItems('Short')), 'Second item');
    const wrapped = drawnOnce(await drawn(twoItems(LONG_DESC)), 'Second item');

    const extra = helveticaHeight(LONG_DESC, DESC_WIDTH, 9.5) - helveticaHeight('Short', DESC_WIDTH, 9.5);
    expect(extra).toBeGreaterThan(0);
    expect(wrapped.y - short.y).toBeCloseTo(extra, 5);
  });

  it('never starts the next row inside a wrapped description', async () => {
    const text = await drawn(twoItems(LONG_DESC));
    const first = drawnOnce(text, LONG_DESC);
    const second = drawnOnce(text, 'Second item');

    expect(second.y).toBeGreaterThanOrEqual(first.y + helveticaHeight(LONG_DESC, DESC_WIDTH, 9.5));
  });

  it('draws every cell of a row on the same line', async () => {
    const text = await drawn(twoItems(LONG_DESC));
    const first = drawnOnce(text, LONG_DESC);

    const rowCells = text.filter((entry) => entry.y === first.y).map((entry) => entry.text);
    expect(rowCells).toEqual([LONG_DESC, '1', 'INR 500.00', 'INR 500.00']);
  });
});

describe('generateInvoicePdf rented items', () => {
  const withRentals: InvoiceData = {
    ...base,
    items: [
      { description: 'Pod booking · Sunset Pod', qty: 1, unit_price: 677.13, amount: 677.13 },
      { description: 'UNO Cards (rent)', qty: 1, unit_price: 42.37, amount: 42.37, section: 'RENTAL' },
      { description: 'UNO Cards (refundable deposit)', qty: 1, unit_price: 25.42, amount: 25.42, section: 'RENTAL' },
    ],
  };

  it('prints rented items in their own block under the ticket, with a second table head', async () => {
    const text = await drawn(withRentals);
    const ticket = drawnOnce(text, 'Pod booking · Sunset Pod');
    const title = drawnOnce(text, 'RENTED ITEMS');
    const rent = drawnOnce(text, 'UNO Cards (rent)');
    const deposit = drawnOnce(text, 'UNO Cards (refundable deposit)');

    expect(title.y).toBeGreaterThan(ticket.y);
    expect(rent.y).toBeGreaterThan(title.y);
    expect(deposit.y).toBeGreaterThan(rent.y);
    // The block repeats the table's own columns under a head of its own.
    expect(text.filter((entry) => entry.text === 'DESCRIPTION')).toHaveLength(2);
    expect(drawnOnce(text, 'Collected at the venue').y).toBe(title.y);
  });

  it('says the deposit is handed back at the venue, never refunded online', async () => {
    const text = (await drawn(withRentals)).map((entry) => entry.text).join(' ');
    expect(text).toContain('The venue hands the refundable deposit back when the item is returned');
    expect(text).toContain('it is not refunded online');
  });

  it('keeps every amount in the shared AMOUNT column, so the totals still line up under it', async () => {
    const text = await drawn(withRentals);
    // At qty 1 the PRICE and AMOUNT cells print the same figure; AMOUNT is the right-most.
    const amountX = (figure: string) => Math.max(...text.filter((entry) => entry.text === figure).map((entry) => entry.x));
    expect(amountX('INR 42.37')).toBe(amountX('INR 677.13'));
    expect(amountX('INR 25.42')).toBe(amountX('INR 677.13'));
  });

  it('draws no rented-items block for a booking without rentals', async () => {
    const text = await texts(base);
    expect(text).not.toContain('RENTED ITEMS');
    expect(text.filter((entry) => entry === 'DESCRIPTION')).toHaveLength(1);
  });
});

/** The bytes of every image pdfkit was asked to draw. */
const drawnImages = async (data: InvoiceData, logo: Buffer | null) => {
  const prototype = (PDFDocument as unknown as { prototype: PDFKit.PDFDocument }).prototype;
  const image = jest.spyOn(prototype, 'image');
  try {
    const doc = new PDFDocument(INVOICE_PAGE);
    drawInvoice(doc, data, logo);
    doc.end();
    return image.mock.calls.map((call) => call[0]);
  } finally {
    image.mockRestore();
  }
};

/** Every string drawn for `data`, in order. */
const texts = async (data: InvoiceData) => (await drawn(data)).map((entry) => entry.text);

describe('generateInvoicePdf totals block', () => {
  it('prints the Smart Incentive row with its percentage', async () => {
    const text = await texts({ ...base, smart_incentive_pct: 10, smart_incentive_amount: 94.16 });

    expect(text).toEqual(expect.arrayContaining(['Smart Incentive (10% off)', '- INR 94.16']));
  });

  it('prints 0% for a Smart Incentive whose percentage was not frozen', async () => {
    const text = await texts({ ...base, smart_incentive_amount: 50 });

    expect(text).toEqual(expect.arrayContaining(['Smart Incentive (0% off)', '- INR 50.00']));
  });

  it('prints no Smart Incentive row when its amount is zero or negative', async () => {
    const zero = await texts({ ...base, smart_incentive_amount: 0, smart_incentive_pct: 10 });
    const negative = await texts({ ...base, smart_incentive_amount: -5, smart_incentive_pct: 10 });

    expect(zero.some((t) => t.startsWith('Smart Incentive'))).toBe(false);
    expect(negative.some((t) => t.startsWith('Smart Incentive'))).toBe(false);
  });

  it('prints the round-off row only when rounding added something', async () => {
    const withRound = await texts({ ...base, round_off: 0.4 });
    const without = await texts({ ...base, round_off: 0 });

    expect(withRound).toEqual(expect.arrayContaining(['Round off', '+ INR 0.40']));
    expect(without).not.toContain('Round off');
  });

  it('splits the charged GST into CGST and SGST when the place of supply is unknown or at home', async () => {
    const text = await texts(base);

    expect(text).toEqual(expect.arrayContaining(['Taxable value', 'CGST (9%)', 'SGST (9%)', 'INR 76.27']));
    expect(text).not.toContain('Subtotal');
    expect(text.some((t) => t.startsWith('IGST'))).toBe(false);
    // Rule 46: where the supply is made, and whether the buyer owes the tax.
    expect(text).toEqual(expect.arrayContaining(['Place of supply', 'Maharashtra (27)', 'Reverse charge', 'No']));
  });

  it('charges the same GST as IGST when the supply is made in another state', async () => {
    const text = await texts({ ...base, place_of_supply: 'Uttar Pradesh' });

    expect(text).toEqual(expect.arrayContaining(['IGST (18%)', 'INR 152.54', 'Uttar Pradesh (09)']));
    expect(text.some((t) => t.startsWith('CGST') || t.startsWith('SGST'))).toBe(false);
  });

  it('states an untaxed deposit apart from the taxable value, so the rows still add up', async () => {
    const text = await texts({ ...base, non_taxable: 47.46 });

    expect(text).toEqual(
      expect.arrayContaining(['Taxable value', 'INR 800.00', 'Not taxed (refundable deposit)', 'INR 47.46'])
    );
  });

  it('prints a plain subtotal and no tax lines on a bill charged no GST', async () => {
    const text = await texts({ ...base, subtotal: 1000, gst_amount: 0, gst_pct: 0 });

    expect(text).toEqual(expect.arrayContaining(['Subtotal', 'INR 1000.00']));
    expect(text).not.toContain('Taxable value');
    expect(text.some((t) => t.startsWith('GST ('))).toBe(false);
  });

  it('prints both coin rows, flooring fractional coins', async () => {
    const text = await texts({ ...base, coins_redeemed: 40.9, coins_earned: 12 });

    expect(text).toEqual(expect.arrayContaining(['Duncit Coins used', '- 40', 'Duncit Coins earned', '+ 12']));
  });

  it('prints only the coin half that is non-zero', async () => {
    const spentOnly = await texts({ ...base, coins_redeemed: 5, coins_earned: 0 });
    const earnedOnly = await texts({ ...base, coins_redeemed: 0, coins_earned: 7 });

    expect(spentOnly).toContain('Duncit Coins used');
    expect(spentOnly).not.toContain('Duncit Coins earned');
    expect(earnedOnly).toContain('Duncit Coins earned');
    expect(earnedOnly).not.toContain('Duncit Coins used');
  });

  it('prints no coin rows when no coins moved', async () => {
    const text = await texts(base);

    expect(text.some((t) => t.startsWith('Duncit Coins'))).toBe(false);
  });
});

describe('generateInvoicePdf header, meta and footer', () => {
  it('uses the configured label, support contacts, terms and footer note', async () => {
    const text = await texts({
      ...base,
      invoice_label: 'RECEIPT',
      invoice_support_email: 'help@duncit.com',
      invoice_support_phone: '+91 90000 00000',
      invoice_terms: 'Refunds within 7 days.',
      invoice_footer_note: 'Thanks for booking!',
    });

    expect(text).toEqual(
      expect.arrayContaining([
        'RECEIPT',
        'Email: help@duncit.com   ·   Phone: +91 90000 00000',
        'Terms',
        'Refunds within 7 days.',
        'Thanks for booking!',
      ])
    );
    expect(text).not.toContain('TAX INVOICE');
    expect(text).not.toContain('This is a computer-generated invoice and does not require a signature.');
  });

  it('prints just the support phone when no support email is set', async () => {
    const text = await texts({ ...base, invoice_support_phone: '+91 90000 00000' });

    expect(text).toContain('Phone: +91 90000 00000');
    expect(text.some((t) => t.startsWith('Email:'))).toBe(false);
  });

  it('falls back to the default label and footer, with no terms block', async () => {
    const text = await texts(base);

    expect(text).toEqual(
      expect.arrayContaining(['TAX INVOICE', 'This is a computer-generated invoice and does not require a signature.'])
    );
    expect(text).not.toContain('Terms');
  });

  it('skips the business address and GSTIN lines when they are blank', async () => {
    const text = await texts({ ...base, business_address: '', business_gstin: '' });

    expect(text).not.toContain('1 HQ Road, Pune');
    expect(text).not.toContain('GSTIN: 27AAAAA0000A1Z5');
  });

  it('draws the configured logo in the band, and the Duncit wordmark when it cannot be read', async () => {
    const logo = fs.readFileSync(path.resolve(__dirname, '../../../_assets/duncit-mark-white.png'));
    const wordmark = fs.readFileSync(path.resolve(__dirname, '../../../_assets/duncit-wordmark-white.png'));

    expect(await drawnImages(base, logo)).toEqual([logo]);
    // The unreadable bytes are tried first, then the bundled wordmark.
    const junk = Buffer.from('not an image');
    expect(await drawnImages(base, junk)).toEqual([junk, wordmark]);
    expect(await drawnImages(base, null)).toEqual([wordmark]);
  });
});

describe('invoiceLogo', () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('returns null without fetching when no logo URL is configured', async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(invoiceLogo(undefined)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the served bytes', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new Uint8Array([7, 8, 9]).buffer,
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(invoiceLogo('https://cdn.example/logo.png')).resolves.toEqual(Buffer.from([7, 8, 9]));
    expect(fetchMock).toHaveBeenCalledWith('https://cdn.example/logo.png');
  });

  it('returns null on a non-OK response', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;

    await expect(invoiceLogo('https://cdn.example/gone.png')).resolves.toBeNull();
  });

  it('returns null when the fetch throws', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('DNS')) as unknown as typeof fetch;

    await expect(invoiceLogo('https://nowhere.invalid/logo.png')).resolves.toBeNull();
  });

  it('still renders the invoice when the configured logo cannot be fetched', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('DNS')) as unknown as typeof fetch;

    const pdf = await generateInvoicePdf({ ...base, invoice_logo_url: 'https://nowhere.invalid/logo.png' });

    expect(isPdf(pdf)).toBe(true);
    // A whole PDF render: past jest's 5s default on a loaded CI runner now and then.
  }, 20_000);
});

describe('generateInvoicePdf failure', () => {
  it('rejects instead of hanging when drawing throws', async () => {
    await expect(generateInvoicePdf({ ...base, subtotal: undefined as unknown as number })).rejects.toBeInstanceOf(
      TypeError
    );
  });
});

describe('invoice brand mark missing from the bundle', () => {
  it('draws no image and heads the band with the business name instead', async () => {
    const realRead = fs.readFileSync;
    const readSpy = jest.spyOn(fs, 'readFileSync').mockImplementation(((
      file: fs.PathOrFileDescriptor,
      options?: unknown
    ) => {
      if (String(file).includes('duncit-wordmark')) throw new Error('ENOENT');
      return realRead(file, options as never);
    }) as typeof fs.readFileSync);
    let isolated: typeof import('@services/invoice/invoice.pdf') | undefined;
    try {
      jest.isolateModules(() => {
        isolated = require('@services/invoice/invoice.pdf') as typeof import('@services/invoice/invoice.pdf');
      });
    } finally {
      readSpy.mockRestore();
    }
    if (!isolated) throw new Error('invoice.pdf did not load');
    const drawWithoutMark = isolated.drawInvoice;

    const doc = new PDFDocument(INVOICE_PAGE);
    const imageSpy = jest.spyOn(doc, 'image');
    const text = await capturePdfText(() => {
      drawWithoutMark(doc, base, null);
      doc.end();
    });

    expect(imageSpy).not.toHaveBeenCalled();
    // Once in the band at the left margin, once more as the issuer under it.
    expect(text.filter((entry) => entry.text === 'Duncit').map((entry) => entry.x)).toEqual([44, 44]);
  });
});

describe('generateInvoicePdf suppliers and complaints', () => {
  const texts = async (data: InvoiceData) => (await drawn(data)).map((entry) => entry.text);

  it('names every supplier above the bill-to card, with its details', async () => {
    const text = await drawn({
      ...base,
      suppliers: [
        { label: 'Hosted by', name: 'Asha Rao', detail: '' },
        { label: 'Products supplied by', name: 'Mugs LLP', detail: 'Pune · GSTIN: G1' },
      ],
    });
    const host = drawnOnce(text, 'Asha Rao');
    const brand = drawnOnce(text, 'Mugs LLP');
    expect(brand.y).toBeGreaterThan(host.y);
    expect(drawnOnce(text, 'BILL TO').y).toBeGreaterThan(brand.y);
    expect(drawnOnce(text, 'Pune · GSTIN: G1').y).toBeGreaterThan(brand.y);
  });

  it('says no GST was charged only on a bill without GST', async () => {
    expect(await texts({ ...base, gst_pct: 0, gst_amount: 0 })).toContain('No GST charged on this bill');
    expect(await texts(base)).not.toContain('No GST charged on this bill');
  });

  it('gives the helpline always, and the officer when there is one', async () => {
    expect(await texts(base)).toContain('National Consumer Helpline: 1915');
    expect(await texts({ ...base, grievance_contact: 'Officer A, o@example.test' })).toContain(
      'Grievance Officer: Officer A, o@example.test   ·   National Consumer Helpline: 1915'
    );
  });
});

describe('what the ticket price includes', () => {
  const ticket_parts = { total: 1000, pod_price: 805.09, platform_fee_pct: 5, platform_fee: 42.37, gst: 152.54 };
  const texts = async (data: InvoiceData) => (await drawn(data)).map((entry) => entry.text);

  it('prints the pod price, the platform fee and the GST under the paid total', async () => {
    const text = await texts({ ...base, ticket_parts });
    const from = text.indexOf('Your ticket price of INR 1000.00 includes');
    expect(from).toBeGreaterThan(text.indexOf('Total Paid'));
    expect(text.slice(from + 1, from + 7)).toEqual(['Pod price', 'INR 805.09', 'Platform fee (5%)', 'INR 42.37', 'GST (18%)', 'INR 152.54']);
  });

  it('has no GST row on a bill charged none, and no block without a fee', async () => {
    const untaxed = await texts({ ...base, gst_pct: 0, gst_amount: 0, ticket_parts: { ...ticket_parts, gst: 0, pod_price: 950, platform_fee: 50 } });
    expect(untaxed).toEqual(expect.arrayContaining(['Pod price', 'Platform fee (5%)']));
    expect(untaxed.some((line) => line.startsWith('GST ('))).toBe(false);
    expect((await texts(base)).some((line) => line.startsWith('Platform fee'))).toBe(false);
  });

  it('moves the totals to a new page when the block would run off this one', async () => {
    const items = Array.from({ length: 12 }, () => base.items[0]);
    const pages = async (data: InvoiceData) => {
      const doc = new PDFDocument(INVOICE_PAGE);
      drawInvoice(doc, data, null);
      const { count } = doc.bufferedPageRange();
      doc.end();
      return count;
    };
    expect(await pages({ ...base, items })).toBe(1);
    expect(await pages({ ...base, items, ticket_parts })).toBe(2);
  });
});

describe('generateInvoicePdf buyer, delivery and HSN details', () => {
  const detailed: InvoiceData = {
    ...base,
    customer_gstin: '27ABCDE1234F1Z5',
    customer_state: 'UP',
    deliver_to_lines: ['7 Lake View', 'Lucknow'],
    items: [
      { description: 'Board game', qty: 1, unit_price: 500, amount: 500, hsn: '9504' },
      { description: 'Gift wrap', qty: 1, unit_price: 347.46, amount: 347.46 },
    ],
  };

  it('prints them on a tax invoice', async () => {
    const text = await texts(detailed);

    expect(text).toEqual(
      expect.arrayContaining(['HSN', '9504', 'GSTIN: 27ABCDE1234F1Z5', 'State: Uttar Pradesh (09)', 'Delivery address: 7 Lake View, Lucknow'])
    );
  });

  it('names no tax detail on a plain invoice, and puts the charged tax back inside the line prices', async () => {
    const text = await texts({ ...detailed, business_gstin: '', invoice_label: 'TAX INVOICE' });

    expect(text).not.toContain('HSN');
    expect(text).not.toContain('TAX INVOICE');
    expect(text.some((t) => t.startsWith('State:') || t.startsWith('GSTIN:'))).toBe(false);
    expect(text).toEqual(expect.arrayContaining(['INVOICE', 'Delivery address: 7 Lake View, Lucknow', 'INR 590.00', 'INR 410.00', 'INR 1000.00']));
  });

  it('leaves the lines as they are when there is nothing to spread the tax over', async () => {
    const text = await texts({ ...base, business_gstin: '', items: [{ description: 'Free seat', qty: 1, unit_price: 0, amount: 0 }] });

    expect(text).toContain('INR 0.00');
  });

  it('draws the loaded photo beside its line and an initial tile for a line without one', async () => {
    const url = 'https://ik.imagekit.io/duncit/cover.png';
    const photo = fs.readFileSync(path.resolve(__dirname, '../../../_assets/duncit-mark-white.png'));
    const data: InvoiceData = {
      ...base,
      items: [
        { description: 'Pod cover line', qty: 1, unit_price: 500, amount: 500, image_url: url },
        { description: 'Bare line', qty: 1, unit_price: 347.46, amount: 347.46 },
      ],
    };
    const doc = new PDFDocument(INVOICE_PAGE);
    const image = jest.spyOn(doc, 'image');

    const text = await capturePdfText(() => {
      drawInvoice(doc, data, null, new Map([[url, photo]]));
      doc.end();
    });

    expect(image.mock.calls.filter((call) => call[0] === photo)).toHaveLength(1);
    expect(text.map((entry) => entry.text)).toContain('B');
    expect(text.map((entry) => entry.text)).not.toContain('P');
  });
});
