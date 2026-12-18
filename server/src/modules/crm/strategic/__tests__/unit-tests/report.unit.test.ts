import { capturePdfText } from '@test/pdf-text';
import { at, bareEntity, compatibility, geoOf } from '../fixtures.upper';
import { fullAddress, plot, printable, reportPdf } from '../../strategic.report';
import type { Report, ReportRow } from '../../strategic.export';
import { compatibilityView, entityView, routeView } from '../../strategic.view';

const WHEN = new Date('2026-12-04T10:00:00.000Z');
const NO_PRICES = { ticket_price: null, per_person_price: null, session_cost: null, hourly_charge: null, minimum_spend: null, budget_max: null };

/** A result nobody knows anything about beyond its name. */
function row(entity: Record<string, unknown> = {}, over: Partial<ReportRow> = {}): ReportRow {
  return {
    id: 'relation',
    entity: entityView(bareEntity({ category: '', area: '', city: '', ...entity })),
    past_events: 0,
    events: [],
    pricing: NO_PRICES,
    capacity: { min: null, max: null },
    member_count: null,
    booking_links: [],
    has_contact: false,
    distance_km: null,
    distance_approximate: true,
    walking: null,
    driving: null,
    compatibility: null,
    matching_topics: [],
    evidence_count: 0,
    contacts: [],
    website: '',
    instagram: '',
    sources: [],
    ...over,
  };
}

const anchor = (over: Record<string, unknown> = {}) => entityView(bareEntity({ name: 'The Barn', geo: geoOf(at(0)), ...over }));
const report = (over: Partial<Report> = {}): Report => ({ anchor: anchor(), radius_km: 5, generated_at: WHEN, rows: [], total: 0, ...over });
/** Every line the report hands to the real pdfkit. */
const drawn = async (data: Report, limitations: readonly string[] = ['Straight lines only.']) =>
  (await capturePdfText(() => reportPdf(data, limitations))).flatMap(({ text }) => text.split('\n'));

describe('plot', () => {
  it('puts the farthest result on the edge of the map, with north up', () => {
    const { points, reach_km } = plot({ anchor: anchor(), rows: [row({ entity_type: 'HOST', geo: geoOf(at(2)) }), row({ geo: geoOf(at(-1)) })] }, 200);
    expect(reach_km).toBeCloseTo(1.99, 1);
    expect(points[0]).toMatchObject({ x: 100, type: 'HOST' });
    expect(points[0].y).toBeCloseTo(0, 5);
    expect(points[1].y).toBeCloseTo(150, 0);
  });

  it('puts a result to the east on the right', () => {
    const { points } = plot({ anchor: anchor(), rows: [row({ geo: { type: 'Point', coordinates: [77.6512, 12.9716] } })] }, 200);
    expect(points[0].x).toBeCloseTo(200, 5);
    expect(points[0].y).toBeCloseTo(100, 5);
  });

  it('never zooms in closer than half a kilometre', () => {
    expect(plot({ anchor: anchor(), rows: [row({ geo: geoOf(at(0.1)) })] }, 200).reach_km).toBe(0.5);
  });

  it('leaves out results with no place, and draws nothing around an anchor with none', () => {
    expect(plot({ anchor: anchor(), rows: [row(), row({ geo: geoOf(at(1)) })] }, 200).points).toHaveLength(1);
    expect(plot({ anchor: anchor({ geo: undefined }), rows: [row({ geo: geoOf(at(1)) })] }, 200)).toEqual({ points: [], reach_km: 0 });
  });
});

describe('fullAddress', () => {
  it('adds the area and city only when the address does not name them', () => {
    expect(fullAddress({ address: '12 Main Road, INDIRANAGAR', area: 'Indiranagar', city: 'Bengaluru' })).toBe('12 Main Road, INDIRANAGAR, Bengaluru');
    expect(fullAddress({ address: '', area: 'Indiranagar', city: 'Bengaluru' })).toBe('Indiranagar, Bengaluru');
    expect(fullAddress({ address: '', area: '', city: '' })).toBe('');
  });
});

describe('printable', () => {
  it('says plainly what is not known', () => {
    expect(printable(row({ name: 'Clay Studio' }))).toEqual([
      'Clay Studio\nVenue',
      'Distance unknown',
      'Quality: not scored\nCompatibility: not scored',
      'Past events: 0',
      '-',
      'No public contact',
      '-',
    ]);
  });

  it('prints every known fact with its unit, and only two sources', () => {
    const cells = printable(
      row(
        { name: 'Clay Studio', category: 'Pottery', area: 'Indiranagar', city: 'Bengaluru', quality_score: 71, lead_id: '64b7f0c2a1e4c9d3f0a1e001' },
        {
          distance_km: 1.234,
          distance_approximate: true,
          walking: routeView({ distance_km: 1.5, minutes: 19, at: WHEN }),
          driving: routeView({ distance_km: 1.9, minutes: 7, at: WHEN }),
          compatibility: compatibilityView(compatibility(64)),
          past_events: 3,
          events: [{ title: 'Clay night', date: '2026-11-20T12:00:00.000Z', place: '', price: null, state: 'COMPLETED', source_url: '', quote: '' }],
          pricing: { ...NO_PRICES, ticket_price: 1500, per_person_price: 800, session_cost: 120_000 },
          capacity: { min: null, max: 40 },
          contacts: [
            { name: 'Nobody', role: '', phone: '', email: '', whatsapp: '9811100009', whatsapp_verified: false, source: 'CRM', source_url: '' },
            { name: 'Meera', role: 'Owner', phone: '9811100001', email: 'meera@clay.in', whatsapp: '', whatsapp_verified: false, source: 'CRM', source_url: '' },
          ],
          website: 'https://clay.in/',
          sources: ['https://clay.in/a', 'https://clay.in/b', 'https://clay.in/c'],
        }
      )
    );
    expect(cells[0]).toBe('Clay Studio\nVenue, Pottery\nIndiranagar, Bengaluru');
    expect(cells[1]).toBe('1.2 km straight line, approximate\n1.5 km walk, 19 min\n1.9 km drive, 7 min');
    expect(cells[2]).toBe('Quality: 71\nCompatibility: 64');
    expect(cells[3]).toMatch(/^Past events: 3\nClay night, .*2026/);
    expect(cells[4]).toBe('INR 1,500 a ticket\nINR 800 a person\nINR 1,20,000 a session\nUp to 40 people');
    expect(cells[5]).toBe('Meera\n9811100001\nmeera@clay.in\nhttps://clay.in/');
    expect(cells[6]).toContain('https://clay.in/b');
    expect(cells[6]).not.toContain('https://clay.in/c');
  });

  it('does not call an exact distance approximate', () => {
    expect(printable(row({}, { distance_km: 2, distance_approximate: false }))[1]).toBe('2.0 km straight line');
  });
});

describe('reportPdf', () => {
  it('draws the anchor, its counts, the map and the limitations', async () => {
    const text = await drawn(
      report({ anchor: anchor({ category: 'Cafe' }), rows: [row({ entity_type: 'HOST', name: 'Meera', geo: geoOf(at(2)) }), row({ name: 'Loft' })], total: 9 })
    );
    expect(text).toEqual(expect.arrayContaining(['STRATEGIC NETWORK REPORT', 'The Barn', 'Venue, Cafe', 'Indiranagar, Bengaluru', 'Radius: 5.0 km', 'Connections listed: 2 of 9', 'Host: 1   Venue: 1   Community: 0', 'Circle: 2.0 km from the anchor. North is up.', 'Limitations', 'Straight lines only.']));
    expect(text).not.toContain('No mapped places to draw.');
  });

  it('says when there is nothing to draw, no address and no radius', async () => {
    const text = await drawn(report({ anchor: anchor({ category: '', geo: undefined, city: '', area: '' }), radius_km: null }));
    expect(text).toEqual(expect.arrayContaining(['Venue', 'No verified location was found', 'Radius: all connections', 'Connections listed: 0 of 0', 'No mapped places to draw.']));
  });

  it('starts a new page with the column heads again when the rows run over', async () => {
    const heads = (text: string[]) => text.filter((line) => line === 'DISTANCE').length;
    const rows = (count: number) => Array.from({ length: count }, (_, index) => row({ name: `Place ${index + 1}` }));
    expect(heads(await drawn(report({ rows: rows(2) })))).toBe(1);
    const long = await drawn(report({ rows: rows(60) }));
    expect(heads(long)).toBeGreaterThan(1);
    expect(long).toContain('Place 60');
  });

  it('keeps the limitations together on a page of their own when they no longer fit', async () => {
    const limitations = Array.from({ length: 20 }, (_, index) => `Limit ${index + 1}`);
    const text = await drawn(report({ rows: [row()] }), limitations);
    expect(text).toContain('Limitations');
    expect(text).toContain('Limit 20');
  });
});
