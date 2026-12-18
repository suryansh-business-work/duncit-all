import { StrategicEntityModel, StrategicEvidenceModel, type StrategicEvidenceDoc, type StrategicEvent, type StrategicFacts } from './strategic.model';
import { NUMBER_FACTS, type PageFacts, type ProvenFact } from './strategic.reader';

/**
 * What research proved about one entity, kept twice on purpose: every fact
 * with its page and its exact words (the evidence trail), and the latest value
 * of each on the entity, where scoring and the tables read it.
 */

const MAX_EVENTS = 20;
const MAX_LINKS = 5;

interface EvidenceRow {
  field: string;
  value: string;
  quote: string;
  source_url: string;
  source_type: 'WEB' | 'INSTAGRAM';
}

const factRow = (fact: ProvenFact): EvidenceRow => ({ field: fact.field, value: fact.value, quote: fact.quote, source_url: fact.source.url, source_type: fact.source.kind });

const eventRow = (event: StrategicEvent): EvidenceRow => ({
  field: 'event',
  value: event.title,
  quote: event.quote,
  source_url: event.source_url,
  source_type: /instagram\.com/i.test(event.source_url) ? 'INSTAGRAM' : 'WEB',
});

/** File each fact once per page; reading the same page again only refreshes when it was read. */
export async function saveEvidence(entityId: string, jobId: string | null, found: Pick<PageFacts, 'events' | 'facts'>): Promise<number> {
  const rows = [...found.facts.map(factRow), ...found.events.map(eventRow)];
  if (rows.length === 0) return 0;
  const read_at = new Date();
  await StrategicEvidenceModel.bulkWrite(
    rows.map(({ field, value, source_url, quote, source_type }) => ({
      updateOne: {
        filter: { entity_id: entityId, field, value, source_url },
        update: { $set: { quote, source_type, job_id: jobId, read_at } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  return rows.length;
}

const eventKey = (event: Pick<StrategicEvent, 'title' | 'date'>) => `${event.title.toLowerCase()}|${event.date?.toISOString().slice(0, 10) ?? ''}`;

/** Events already known plus the new ones; a fresh reading of the same event replaces the old. */
export function mergeEvents(known: readonly StrategicEvent[], found: readonly StrategicEvent[]): StrategicEvent[] {
  const merged = new Map([...known, ...found].map((event) => [eventKey(event), event]));
  const time = (event: StrategicEvent) => event.date?.getTime() ?? 0;
  return [...merged.values()].sort((a, b) => time(b) - time(a)).slice(0, MAX_EVENTS);
}

/** The entity's own copy of what the pages proved. A fact no page stated this time keeps its earlier value. */
export function mergeFacts(known: StrategicFacts | null | undefined, found: Pick<PageFacts, 'events' | 'facts'>): Partial<StrategicFacts> {
  const numbers = Object.fromEntries(
    NUMBER_FACTS.map((field) => [field, found.facts.find((fact) => fact.field === field)] as const)
      .filter((entry): entry is [(typeof NUMBER_FACTS)[number], ProvenFact] => entry[1] !== undefined)
      .map(([field, fact]) => [field, Number(fact.value)])
  );
  const links = found.facts.filter((fact) => fact.field === 'booking_link').map((fact) => fact.value);
  return {
    ...numbers,
    events: mergeEvents(known?.events ?? [], found.events),
    booking_links: [...new Set([...links, ...(known?.booking_links ?? [])])].slice(0, MAX_LINKS),
  };
}

export async function recordFacts(entityId: string, jobId: string | null, found: Pick<PageFacts, 'events' | 'facts'>): Promise<number> {
  const saved = await saveEvidence(entityId, jobId, found);
  const entity = await StrategicEntityModel.findById(entityId).select('facts').lean<{ facts?: StrategicFacts }>();
  const facts = Object.fromEntries(Object.entries(mergeFacts(entity?.facts, found)).map(([field, value]) => [`facts.${field}`, value]));
  await StrategicEntityModel.updateOne({ _id: entityId }, { $set: { ...facts, enriched_at: new Date() } });
  return saved;
}

export const evidenceFor = (entityId: string) =>
  StrategicEvidenceModel.find({ entity_id: entityId }).sort({ read_at: -1, field: 1 }).limit(200).lean<StrategicEvidenceDoc[]>();
