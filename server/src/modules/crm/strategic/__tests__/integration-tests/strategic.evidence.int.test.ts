import { evidenceFor, mergeEvents, mergeFacts, recordFacts, saveEvidence } from '../../strategic.evidence';
import { StrategicEvidenceModel, type StrategicEvent } from '../../strategic.model';
import type { PageText, ProvenFact } from '../../strategic.reader';
import { entityRow, FACTS, newId, seedEntity } from '../fixtures.lower';

/** What the pages proved: every fact with its page and its words, and the latest value of each on the entity. */

const SITE: PageText = { kind: 'WEB', url: 'https://claybarn.in/', title: 'Clay Barn', text: 'Seats 40' };
const PROFILE: PageText = { kind: 'INSTAGRAM', url: 'https://www.instagram.com/claybarn/', title: 'Clay Barn', text: 'Seats 60' };
const fact = (field: ProvenFact['field'], value: string, source = SITE): ProvenFact => ({ field, value, quote: `Seats ${value}`, source });
const event = (title: string, over: Partial<StrategicEvent> = {}): StrategicEvent => ({
  title,
  date: new Date('2026-11-02T00:00:00Z'),
  place: '',
  price: null,
  state: 'COMPLETED',
  source_url: 'https://claybarn.in/events',
  quote: `${title} on 2 November`,
  ...over,
});

describe('saveEvidence', () => {
  it('files each fact with its page and its exact words', async () => {
    const id = newId();
    const saved = await saveEvidence(id, 'job-1', {
      facts: [fact('capacity_max', '40')],
      events: [event('Raku night'), event('Glaze day', { source_url: 'https://www.instagram.com/p/1/' })],
    });
    expect(saved).toBe(3);
    const rows = (await evidenceFor(id)).sort((a, b) => a.value.localeCompare(b.value));
    expect(rows.map((row) => [row.field, row.value, row.source_type, row.source_url, row.quote, row.job_id])).toEqual([
      ['capacity_max', '40', 'WEB', 'https://claybarn.in/', 'Seats 40', 'job-1'],
      ['event', 'Glaze day', 'INSTAGRAM', 'https://www.instagram.com/p/1/', 'Glaze day on 2 November', 'job-1'],
      ['event', 'Raku night', 'WEB', 'https://claybarn.in/events', 'Raku night on 2 November', 'job-1'],
    ]);
  });

  it('reading the same page again only refreshes when it was read; another page is another proof', async () => {
    const id = newId();
    await saveEvidence(id, 'job-1', { facts: [fact('capacity_max', '40')], events: [] });
    await StrategicEvidenceModel.updateMany({}, { $set: { read_at: new Date('2026-01-01T00:00:00Z') } });
    await saveEvidence(id, 'job-2', { facts: [fact('capacity_max', '40'), fact('capacity_max', '40', PROFILE)], events: [] });
    const rows = await evidenceFor(id);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.job_id === 'job-2' && row.read_at.getTime() > Date.parse('2026-06-01'))).toBe(true);
  });

  it('writes nothing when nothing was proved', async () => {
    expect(await saveEvidence(newId(), null, { facts: [], events: [] })).toBe(0);
    expect(await StrategicEvidenceModel.countDocuments({})).toBe(0);
  });

  it('lists the newest reading first', async () => {
    const id = newId();
    await saveEvidence(id, null, { facts: [fact('capacity_max', '40')], events: [] });
    await StrategicEvidenceModel.updateMany({}, { $set: { read_at: new Date('2026-01-01T00:00:00Z') } });
    await saveEvidence(id, null, { facts: [fact('capacity_max', '60', PROFILE)], events: [] });
    expect((await evidenceFor(id)).map((row) => row.value)).toEqual(['60', '40']);
  });
});

describe('mergeEvents', () => {
  it('one event is one title on one day; a fresh reading replaces the old', () => {
    const merged = mergeEvents([event('Raku Night', { price: 400 })], [event('raku night', { price: 500 }), event('Raku Night', { date: null })]);
    expect(merged.map((row) => [row.title, row.price, row.date === null])).toEqual([
      ['raku night', 500, false],
      ['Raku Night', null, true],
    ]);
  });

  it('keeps the twenty newest, undated ones last', () => {
    const many = Array.from({ length: 25 }, (_value, index) => event(`E${index}`, { date: new Date(Date.UTC(2026, 0, index + 1)) }));
    const merged = mergeEvents([event('Undated', { date: null })], many);
    expect(merged).toHaveLength(20);
    expect([merged[0].title, merged[19].title]).toEqual(['E24', 'E5']);
  });
});

describe('mergeFacts', () => {
  it('a fact no page stated this time keeps its earlier value', () => {
    const merged = mergeFacts(
      { ...FACTS, capacity_max: 40, booking_links: ['https://old.in/'] },
      { facts: [fact('hourly_charge', '1500'), fact('booking_link', 'https://new.in/')], events: [] }
    );
    expect(merged).toEqual({ hourly_charge: 1500, events: [], booking_links: ['https://new.in/', 'https://old.in/'] });
    expect(merged).not.toHaveProperty('capacity_max');
  });

  it('starts from nothing, and keeps five booking links', () => {
    expect(mergeFacts(null, { facts: [], events: [] })).toEqual({ events: [], booking_links: [] });
    const links = Array.from({ length: 7 }, (_value, index) => fact('booking_link', `https://b${index}.in/`));
    expect(mergeFacts(undefined, { facts: links, events: [] }).booking_links).toHaveLength(5);
  });
});

describe('recordFacts', () => {
  it('writes the proof and the latest values, leaving other facts alone', async () => {
    const entity = await seedEntity('VENUE', {
      facts: { ...FACTS, member_count: 12, events: [event('Old show', { date: new Date('2026-01-01T00:00:00Z') })] },
    });
    const id = String(entity._id);
    expect(await recordFacts(id, 'job-1', { facts: [fact('capacity_max', '40')], events: [event('Raku night')] })).toBe(2);
    const stored = await entityRow(id);
    expect(stored.facts).toMatchObject({ capacity_max: 40, member_count: 12 });
    expect(stored.facts?.events.map((row) => row.title)).toEqual(['Raku night', 'Old show']);
    expect(stored.enriched_at).toBeInstanceOf(Date);
  });

  it('an entity deleted meanwhile is not brought back', async () => {
    const id = newId();
    expect(await recordFacts(id, null, { facts: [], events: [] })).toBe(0);
    expect(await entityRow(id)).toBeNull();
  });
});
