import PDFDocument from 'pdfkit';
import { capturePdfText, drawnOnce } from '@test/pdf-text';
import { PDF_PALETTE } from '@services/pdf/document';
import { WORDMARK_WHITE } from '@services/pdf/money-layout';
import { TICKET_PAGE, generateTicketPdf, ticketQr, type TicketPdfData } from '@services/ticket/ticket.pdf';

const base: TicketPdfData = {
  brand: 'Duncit',
  ticket_code: 'TCK-000123',
  status: 'VALID',
  qr_token: 'signed.qr.token',
  event_title: 'Sunset Rooftop Pod',
  date_label: '4 Jul 2026, 7:30 PM',
  mode: 'IN_PERSON',
  venue_name: 'Duncit Studio',
  venue_address: '12 MG Road, Pune',
  meeting_platform: null,
  attendee_name: 'Riya Sharma',
  attendee_email: 'riya@x.com',
};

const isPdf = (b: Buffer) => b.length > 800 && b.subarray(0, 5).toString() === '%PDF-';

describe('generateTicketPdf (brand band + logo)', () => {
  it('renders an in-person ticket with the brand mark', async () => {
    expect(isPdf(await generateTicketPdf(base))).toBe(true);
  });

  it('renders a virtual ticket (meeting platform, no venue address)', async () => {
    expect(
      isPdf(
        await generateTicketPdf({
          ...base,
          mode: 'VIRTUAL',
          venue_name: null,
          venue_address: null,
          meeting_platform: 'Google Meet',
          status: 'CHECKED_IN',
        })
      )
    ).toBe(true);
  });
});

const prototype = (PDFDocument as unknown as { prototype: PDFKit.PDFDocument }).prototype;

const drawn = (over: Partial<TicketPdfData> = {}) => capturePdfText(() => generateTicketPdf({ ...base, ...over }));

describe('what the ticket says', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('says how many people it admits only when that is more than one', async () => {
    const group = await drawn({ seats: 3 });
    drawnOnce(group, 'ADMITS 3');
    drawnOnce(group, '3 people');

    const single = await drawn({ seats: 1 });
    expect(single.some((entry) => entry.text.startsWith('ADMITS'))).toBe(false);
  });

  it('gives a long event name up to three smaller lines, and never more', async () => {
    const title = 'Sunday sunset board games and storytelling circle at the riverside rooftop '.repeat(2).trim();
    const endless = `${title} ${title}`;
    const [long, longer, short] = [
      await drawn({ event_title: title }),
      await drawn({ event_title: endless }),
      await drawn(),
    ];

    expect(drawnOnce(long, title).width).toBe(595.28 - 200 - 28 - 24);
    // Three lines at 15pt sit well below one line at 18pt.
    expect(drawnOnce(long, 'WHEN').y).toBeGreaterThan(drawnOnce(short, 'WHEN').y + 25);
    // Twice the text is cut with an ellipsis rather than pushing the details further down.
    expect(drawnOnce(longer, 'WHEN').y).toBe(drawnOnce(long, 'WHEN').y);
  });

  it('marks a venue it does not know with a dash, and leaves the address row out', async () => {
    const text = await drawn({ venue_name: null, venue_address: null });

    drawnOnce(text, 'VENUE');
    drawnOnce(text, '\u2014');
    expect(text.some((entry) => entry.text === 'ADDRESS')).toBe(false);
  });

  it('calls an online pod a meeting, named by its platform or simply Online', async () => {
    const online = await drawn({ mode: 'VIRTUAL', venue_name: null, date_label: '' });

    drawnOnce(online, 'MEETING');
    drawnOnce(online, 'Online');
    // An empty value still draws a dash rather than an empty row.
    drawnOnce(online, '\u2014');
    expect(online.some((entry) => entry.text === 'ADDRESS')).toBe(false);
  });

  it('paints a used ticket in the success colour and a valid one in the brand colour', async () => {
    const colourOf = async (status: string) => {
      const fill = jest.spyOn(prototype, 'fillColor');
      const text = jest.spyOn(prototype, 'text');
      await generateTicketPdf({ ...base, status });
      const at = text.mock.invocationCallOrder[text.mock.calls.findIndex((call) => String(call[0]) === status)];
      const before = fill.mock.invocationCallOrder.filter((order) => order < at).length;
      const colour = fill.mock.calls[before - 1][0];
      jest.restoreAllMocks();
      return colour;
    };

    expect(await colourOf('CHECKED_IN')).toBe(PDF_PALETTE.success);
    expect(await colourOf('VALID')).toBe(PDF_PALETTE.accent);
  });
});

describe('the ticket band', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.dontMock('@services/pdf/money-layout');
  });

  it('wears the Duncit wordmark', async () => {
    const image = jest.spyOn(prototype, 'image');
    const text = await drawn();

    expect(image.mock.calls[0][0]).toEqual(WORDMARK_WHITE);
    expect(text.some((entry) => entry.text === 'Duncit')).toBe(false);
  });

  it('heads itself with the business name when the wordmark cannot be drawn', async () => {
    const realImage = prototype.image;
    jest.spyOn(prototype, 'image').mockImplementation(function draw(this: PDFKit.PDFDocument, ...args: unknown[]) {
      if (args[0] === WORDMARK_WHITE) throw new Error('unreadable image');
      return (realImage as (...a: unknown[]) => PDFKit.PDFDocument).apply(this, args);
    } as never);

    expect(drawnOnce(await drawn(), 'Duncit').x).toBe(28);
  });

  it('heads itself with the business name when the bundle has no wordmark', async () => {
    let isolated: typeof import('@services/ticket/ticket.pdf') | undefined;
    jest.isolateModules(() => {
      jest.doMock('@services/pdf/money-layout', () => ({
        ...jest.requireActual('@services/pdf/money-layout'),
        WORDMARK_WHITE: null,
      }));
      isolated = require('@services/ticket/ticket.pdf') as typeof import('@services/ticket/ticket.pdf');
    });
    const qr = await ticketQr(base.qr_token);
    const image = jest.spyOn(prototype, 'image');
    const text = await capturePdfText(() => {
      const doc = new PDFDocument(TICKET_PAGE);
      isolated?.drawTicket(doc, base, qr);
      doc.end();
    });

    // Only the QR is drawn as an image.
    expect(image.mock.calls.map((call) => call[0])).toEqual([qr]);
    expect(drawnOnce(text, 'Duncit').x).toBe(28);
  });
});
