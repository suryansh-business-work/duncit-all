import { createHash } from 'node:crypto';
import { logs } from '@observability/log';
import { askForJson, text } from '@modules/crm/marketing/social/social.llm';
import { searchPlaces, searchProfiles, searchWeb, type PlaceHit, type ProfileHit, type WebHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import { geocodeAddress, type GeocodedAddress } from '@modules/platform/location/location.geo';
import { provenQuote } from '@modules/crm/leadResearch/leadResearch.ai';
import { StrategicSearchCacheModel, type StrategicEvent } from './strategic.model';

/**
 * Reading the public web for Strategic Onboarding: searches (kept for a day)
 * and the AI that points at facts inside what they returned.
 *
 * What a page says is untrusted text. The AI is only ever asked to copy a
 * phrase out of it, and each answer is checked here, in code: the phrase must
 * be in the named source word for word, a number must be in the phrase, the
 * page must be about this business, and the link kept is the search result's
 * own, never one the AI wrote. Whatever fails a check is dropped, so a page
 * that tells the AI to do something can change nothing.
 */

const LOG = 'strategic';

async function cached<T>(kind: string, query: string, fetchFresh: () => Promise<T>): Promise<T> {
  const key = createHash('sha256').update(`${kind}:${query.trim().toLowerCase()}`).digest('hex');
  const hit = await StrategicSearchCacheModel.findOne({ key }).lean<{ value: T }>();
  if (hit) return hit.value;
  const value = await fetchFresh();
  // "No answer" is not an answer to keep: the next ask may find the source working again.
  if (value === null) return value;
  await StrategicSearchCacheModel.updateOne({ key }, { $set: { value, created_at: new Date() } }, { upsert: true });
  return value;
}

export const cachedPlaces = (query: string): Promise<PlaceHit[]> => cached('places', query, () => searchPlaces(query));
export const cachedProfiles = (query: string): Promise<ProfileHit[]> => cached('profiles', query, () => searchProfiles(query));
export const cachedWeb = (query: string): Promise<WebHit[]> => cached('web', query, () => searchWeb(query));

export const cachedAddress = (address: string): Promise<GeocodedAddress | null> => cached('address', address, () => geocodeAddress(address));

export interface PageText {
  kind: 'WEB' | 'INSTAGRAM';
  url: string;
  title: string;
  text: string;
}

export const NUMBER_FACTS = ['hourly_charge', 'per_person_price', 'minimum_spend', 'capacity_min', 'capacity_max', 'avg_ticket_price', 'member_count'] as const;
export type NumberFact = (typeof NUMBER_FACTS)[number];

export interface ProvenFact {
  field: NumberFact | 'booking_link' | 'address';
  value: string;
  quote: string;
  source: PageText;
}

export interface PageFacts {
  events: StrategicEvent[];
  facts: ProvenFact[];
  /** Why nothing was read, when the AI could not be asked. */
  note: string;
}

const MAX_SOURCES = 8;
const MAX_EVENTS = 10;

const plain = (value: string) => value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The page names this business: its whole name, or its first two words when the name is longer. */
export function mentions(source: PageText, name: string): boolean {
  const body = plain(`${source.title} ${source.text}`);
  const page = ` ${body} `;
  const words = plain(name).split(' ').filter(Boolean);
  if (words.length === 0) return false;
  return page.includes(` ${words.join(' ')} `) || (words.length > 2 && page.includes(` ${words.slice(0, 2).join(' ')} `));
}

const sourceAt = (sources: readonly PageText[], ref: unknown): PageText | undefined => sources[Number.parseInt(text(ref).replace(/^S/i, ''), 10) - 1];

/** "₹1,500 per head" proves 1500; a number that is not in the phrase proves nothing. */
export function numberIn(quote: string, value: number): boolean {
  const numbers = quote.replaceAll(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.some((found) => Number(found) === value);
}

const positiveNumber = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(text(value).replaceAll(',', ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

type Row = Record<string, unknown>;
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((row): row is Row => typeof row === 'object' && row !== null) : []);

function factOf(row: Row, sources: readonly PageText[], name: string): ProvenFact | null {
  const source = sourceAt(sources, row.source);
  const quote = provenQuote(text(row.quote), source);
  if (!source || !quote || !mentions(source, name)) return null;
  const field = text(row.field);
  if (field === 'booking_link') return { field, value: source.url, quote, source };
  if (field === 'address') return { field, value: quote, quote, source };
  const value = positiveNumber(row.value);
  if (!(NUMBER_FACTS as readonly string[]).includes(field) || value === null || !numberIn(quote, value)) return null;
  return { field: field as NumberFact, value: String(value), quote, source };
}

/** The date, when the phrase itself carries its day and the date is a real one. */
function dateIn(quote: string, raw: unknown): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(raw));
  if (!match || !numberIn(quote.replaceAll(/(\d)(?:st|nd|rd|th)\b/gi, '$1'), Number(match[3]))) return null;
  const date = new Date(`${match[0]}T00:00:00.000Z`);
  // 30 February parses as 2 March, so the day has to come back as it was written.
  return Number.isNaN(date.getTime()) || !date.toISOString().startsWith(match[0]) ? null : date;
}

/** A date in the past is not proof that an event happened: the page has to say it did. */
function stateOf(date: Date | null, verdict: string, now: Date): StrategicEvent['state'] {
  if (date && date.getTime() > now.getTime()) return 'UPCOMING';
  return verdict === 'HAPPENED' ? 'COMPLETED' : 'UNCONFIRMED';
}

function eventOf(row: Row, sources: readonly PageText[], name: string, now: Date): StrategicEvent | null {
  const source = sourceAt(sources, row.source);
  const quote = provenQuote(text(row.quote), source);
  const title = text(row.title).slice(0, 160);
  if (!source || !quote || !title || !mentions(source, name)) return null;
  if (!plain(`${source.title} ${source.text}`).includes(plain(title))) return null;
  const date = dateIn(quote, row.date);
  const price = positiveNumber(row.price);
  return {
    title,
    date,
    place: plain(source.text).includes(plain(text(row.place))) ? text(row.place).slice(0, 160) : '',
    price: price !== null && numberIn(quote, price) ? price : null,
    state: stateOf(date, text(row.verdict), now),
    source_url: source.url,
    quote,
  };
}

const sourceBlock = (sources: readonly PageText[]) =>
  sources.map((source, index) => `S${index + 1} [${source.kind}] ${source.url}\n${source.title}\n${source.text.replaceAll(/\s+/g, ' ').slice(0, 900)}`).join('\n\n');

/** The events, prices, sizes, booking page and address these pages prove about one business. */
export async function readPages(business: { name: string; type: string; city: string }, pages: readonly PageText[], detail: string): Promise<PageFacts> {
  const sources = pages.slice(0, MAX_SOURCES);
  if (sources.length === 0) return { events: [], facts: [], note: '' };
  try {
    const answer = await askForJson({
      task: 'crm.strategic_facts',
      systemKey: 'crm.strategic.facts',
      userKey: 'crm.strategic.facts.user',
      variables: { business: `${business.name} (${business.type.toLowerCase()}, ${business.city || 'city unknown'})`, sources: sourceBlock(sources) },
      detail,
      maxTokens: 1500,
    });
    const now = new Date();
    return {
      events: rowsOf(answer.events)
        .map((row) => eventOf(row, sources, business.name, now))
        .filter((event): event is StrategicEvent => event !== null)
        .slice(0, MAX_EVENTS),
      facts: rowsOf(answer.facts)
        .map((row) => factOf(row, sources, business.name))
        .filter((fact): fact is ProvenFact => fact !== null),
      note: '',
    };
  } catch (error) {
    logs.server.warn(LOG, 'readPages', { error, detail, msg: 'AI reader unavailable; nothing was read from these pages' });
    return { events: [], facts: [], note: `The AI reader did not answer (${(error as Error).message}).` };
  }
}

export const webPages = (hits: readonly WebHit[]): PageText[] => hits.map((hit) => ({ kind: /instagram\.com/i.test(hit.link) ? 'INSTAGRAM' : 'WEB', url: hit.link, title: hit.title, text: hit.snippet }));
