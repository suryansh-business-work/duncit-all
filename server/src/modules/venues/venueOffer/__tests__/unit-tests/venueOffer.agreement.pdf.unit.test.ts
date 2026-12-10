/**
 * What each side's contract PDF says. The document is drawn onto a recording
 * stand-in for pdfkit, so every printed line can be asserted: the terms in
 * plain words, the go-ahead rule only when there is one, and ONLY the reader's
 * own payout (the host's copy never shows the venue's, nor the other way round).
 */
jest.mock('@services/pdf/document', () => {
  const actual = jest.requireActual<typeof import('@services/pdf/document')>('@services/pdf/document');
  return { ...actual, renderPdf: jest.fn() };
});

import { renderPdf } from '@services/pdf/document';
import { agreementPdfFilename, renderAgreementPdf, type AgreementPdfData } from '../../venueOffer.agreement.pdf';
import type { VenueAgreement } from '../../venueOffer.types';

/** Every text the agreement draws, in order. */
function drawnText(data: AgreementPdfData): Promise<string[]> {
  const texts: string[] = [];
  const doc: Record<string, unknown> = { page: { width: 595.28, height: 841.89 } };
  const chain = () => doc;
  for (const name of ['rect', 'fill', 'fillColor', 'font', 'fontSize', 'moveTo', 'lineTo', 'strokeColor', 'stroke', 'roundedRect']) doc[name] = chain;
  doc.text = (value: string) => {
    texts.push(value);
    return doc;
  };
  doc.heightOfString = () => 14;
  (renderPdf as jest.Mock).mockImplementation((draw: (d: unknown) => void) => {
    draw(doc);
    return Promise.resolve(Buffer.from('%PDF'));
  });
  return renderAgreementPdf(data).then(() => texts);
}

const record = (over: Partial<VenueAgreement> = {}): VenueAgreement =>
  ({
    agreement_no: 'AGR-20270301-DD44EE55',
    agreed_at: new Date('2027-03-01T10:00:00Z'),
    closed_by: 'VENUE',
    auto_accepted: false,
    model: 'PER_GUEST',
    rate: 250,
    venue_min_guests: 8,
    venue_total: 3000,
    ticket_price: 499,
    min_paid_guests: 8,
    confirm_at_paid_guests: 8,
    max_paid_guests: 11,
    booking_cutoff_at: new Date('2027-03-09T12:30:00Z'),
    host_payout_min: 916,
    host_payout_max: 2136,
    venue_payout_min: 2250,
    venue_payout_max: 3000,
    outcome: null,
    outcome_at: null,
    ...over,
  }) as VenueAgreement;

const data = (over: Partial<AgreementPdfData> = {}, rec: Partial<VenueAgreement> = {}): AgreementPdfData => ({
  side: 'HOST',
  record: record(rec),
  pod_title: 'Rooftop Jam',
  venue_name: 'Sky Deck',
  host_name: 'Meera Nair',
  date: '10 Mar 2027',
  time: '06:00 PM – 08:00 PM',
  agreed_on: '1 Mar 2027, 03:30 PM',
  cutoff: '9 Mar 2027, 06:00 PM',
  currency_symbol: '₹',
  ...over,
});

describe('the contract PDF', () => {
  it('prints the agreed terms, the go-ahead rule and the host’s own payout only', async () => {
    const texts = await drawnText(data());
    const all = texts.join('\n');
    expect(texts).toEqual(
      expect.arrayContaining([
        'Booking Agreement',
        'AGR-20270301-DD44EE55  ·  Agreed on 1 Mar 2027, 03:30 PM',
        'Rooftop Jam',
        'Sky Deck',
        'Meera Nair',
        '11 paid guests + 1 host',
        "8 paid guests (the host's seat does not count)",
        '9 Mar 2027, 06:00 PM',
        'Your net payout',
        'at 8 paid guests',
        'at 11 paid guests',
        '[x] Host agreed  ·  [x] Venue agreed',
      ])
    );
    expect(all).toMatch(/250 per guest \(at least 8 guests\)/);
    expect(all).toContain('If fewer than 8 guests have paid by 9 Mar 2027, 06:00 PM, the pod is cancelled, every guest gets a 100% refund');
    expect(all).toMatch(/916/);
    expect(all).toMatch(/2,136/);
    expect(all).not.toMatch(/2,250|3,000/);
  });

  it('the venue’s copy shows the venue’s payout, never the host’s, and says when the venue agreed by itself', async () => {
    const all = (await drawnText(data({ side: 'VENUE' }, { auto_accepted: true }))).join('\n');
    expect(all).toMatch(/2,250/);
    expect(all).toMatch(/3,000/);
    expect(all).not.toMatch(/916|2,136/);
    expect(all).toContain('[x] Host agreed  ·  [x] Venue agreed (accepted automatically, as set by the venue)');
  });

  it('with no minimum of paid guests there is no rule, no go-ahead row and no cutoff row', async () => {
    const texts = await drawnText(data({ cutoff: null }, { min_paid_guests: null, booking_cutoff_at: null }));
    const all = texts.join('\n');
    expect(all).not.toContain('If fewer than');
    expect(texts).not.toContain('Pod goes ahead at');
    expect(texts).not.toContain('Booking cutoff');
  });

  it('a minimum with no cutoff prints the go-ahead row but no rule', async () => {
    const texts = await drawnText(data({ cutoff: null }));
    expect(texts).toContain('Pod goes ahead at');
    expect(texts.join('\n')).not.toContain('If fewer than');
  });

  it('a free booking and a free ticket read as free', async () => {
    const texts = await drawnText(data({}, { model: 'FREE', ticket_price: 0 }));
    expect(texts).toContain('free (no charge)');
    expect(texts).toContain('Free');
  });

  it('prices hourly and flat bookings in words, and a per-guest price with no floor without one', async () => {
    expect((await drawnText(data({}, { model: 'PER_HOUR', rate: 800 }))).join('\n')).toMatch(/800 per hour$/m);
    expect((await drawnText(data({}, { model: 'FLAT', rate: 5000 }))).join('\n')).toMatch(/5,000 for the booking$/m);
    expect((await drawnText(data({}, { venue_min_guests: 0 }))).join('\n')).toMatch(/250 per guest$/m);
    // A model a newer server sends: the amount alone, never "undefined".
    const unknown = (await drawnText(data({}, { model: 'PER_TABLE' as never }))).join('\n');
    expect(unknown).toMatch(/250$/m);
    expect(unknown).not.toContain('undefined');
  });

  it('travels under the agreement number', () => {
    expect(agreementPdfFilename('AGR-20270301-DD44EE55')).toBe('AGR-20270301-DD44EE55.pdf');
  });
});
