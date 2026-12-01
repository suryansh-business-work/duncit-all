import { GraphQLError } from 'graphql';
import { inSequence } from '@utils/in-sequence';
import { logs } from '@observability/log';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { searchPlaces, searchWeb, serperReady } from '../igLeads/igLead.serper';
import { withRun, type RunActor, type RunContext } from '../runs/marketingRun.service';
import { askForJson, stringList, text } from '../social/social.llm';
import { businessText } from './competitor.analysis';
import { fenced } from './competitor.context';
import { parseLink, sourceKey, type ParsedLink } from './competitor.links';
import { CompetitorBusinessModel, CompetitorModel, CompetitorSourceModel, type CompetitorBusinessDoc } from './competitor.model';
import { CompetitorCandidateModel, CompetitorSearchModel } from './competitor.results.model';
import { loadCompetitorSettings } from './competitor.settings';
import { LIMITS } from './competitor.types';
import { finite } from './competitor.web';

/**
 * Finding competitors on the internet: the AI plans the searches, Google (by
 * Serper) answers, and the AI picks the real competitors out of the results.
 * What it picks waits as a candidate until a person adds or dismisses it, and
 * one that was dismissed or is already tracked is never offered again.
 */
const MAX_QUERIES = 5;
const MAX_RESULTS = 60;
const STALE_MS = 15 * 60_000;
const DUNCIT = 'duncit';

export interface SearchHit {
  title: string;
  link: string;
  snippet: string;
}

const refuse = (message: string, code: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

async function trackedNames(): Promise<string[]> {
  const rows = await CompetitorModel.find({ status: { $ne: 'ARCHIVED' } }).sort({ name: 1 }).limit(LIMITS.competitors).select('name').lean();
  return rows.map(({ name }) => name);
}

interface SearchPlan {
  queries: string[];
  place_query: string;
}

async function planSearch(business: CompetitorBusinessDoc, tracked: readonly string[], brief: string, searchId: string): Promise<SearchPlan> {
  const answer = await askForJson({
    task: 'marketing.competitor_discover',
    systemKey: 'competitors.discover_plan',
    userKey: 'competitors.discover_plan.user',
    variables: { business: businessText(business), tracked: tracked.join(', ') || 'none', brief: brief || 'none' },
    detail: `search ${searchId}`,
    maxTokens: 600,
  });
  const queries = stringList(answer.queries, MAX_QUERIES).map((query) => query.trim().slice(0, 160)).filter(Boolean);
  if (queries.length === 0) refuse('The AI could not plan a search for this business. Say more about it in Settings › Businesses.', 'AI_UNREADABLE');
  return { queries, place_query: text(answer.place_query).slice(0, 160) };
}

const fromPlaces = async (query: string): Promise<SearchHit[]> =>
  (await searchPlaces(query)).map((place) => ({ title: place.title, link: place.website || place.maps_url, snippet: [place.category, place.address].filter(Boolean).join(' · ') }));

/** Every result once, by address, without Duncit's own pages. */
async function collect(plan: SearchPlan): Promise<SearchHit[]> {
  const lists = await inSequence(plan.queries, (query) => searchWeb(query));
  const places = plan.place_query ? await fromPlaces(plan.place_query) : [];
  const seen = new Map<string, SearchHit>();
  for (const hit of [...lists.flat(), ...places]) {
    const own = hit.link.toLowerCase().includes(`${DUNCIT}.`);
    if (hit.link && !own && !seen.has(hit.link)) seen.set(hit.link, hit);
  }
  return [...seen.values()].slice(0, MAX_RESULTS);
}

export interface PickedCompetitor {
  name: string;
  city: string;
  why: string;
  fit_score: number | null;
  hits: SearchHit[];
}

/** The AI's picks, held to results that were really returned. */
export function picksOf(value: unknown, hits: readonly SearchHit[], limit: number): PickedCompetitor[] {
  const byRef = new Map(hits.map((hit, index) => [`R${index + 1}`, hit]));
  return (Array.isArray(value) ? value : [])
    .slice(0, limit)
    .map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      const fit = finite(item.fit);
      const refs = stringList(item.refs, 10).map((ref) => byRef.get(ref.replaceAll(/[[\]\s]/g, '').toUpperCase()));
      return {
        name: text(item.name).slice(0, LIMITS.name.max),
        city: text(item.city).slice(0, LIMITS.city),
        why: text(item.why).slice(0, 400),
        fit_score: fit === null ? null : Math.max(0, Math.min(100, Math.round(fit))),
        hits: refs.filter((hit): hit is SearchHit => hit !== undefined),
      };
    })
    .filter((pick) => pick.name.length >= LIMITS.name.min && pick.hits.length > 0);
}

async function pick(business: CompetitorBusinessDoc, tracked: readonly string[], hits: readonly SearchHit[], limit: number, searchId: string): Promise<PickedCompetitor[]> {
  if (hits.length === 0) return [];
  const lines = hits.map((hit, index) => `[R${index + 1}] ${hit.title} · ${hit.link} · ${hit.snippet}`.replaceAll(/\s+/g, ' ').slice(0, 400));
  const answer = await askForJson({
    task: 'marketing.competitor_discover',
    systemKey: 'competitors.discover_pick',
    userKey: 'competitors.discover_pick.user',
    variables: { business: businessText(business), tracked: tracked.join(', ') || 'none', limit: String(limit), results: fenced('search results', lines.join('\n')) },
    detail: `search ${searchId}`,
    maxTokens: 3000,
  });
  return picksOf(answer.competitors, hits, limit);
}

const nameKey = (name: string): string => name.toLowerCase().replaceAll(/[^\p{L}\p{M}\p{N}]+/gu, '');

/** The company's own accounts and site among the results that named it; an article about it is not one. */
export function linksOf(picked: PickedCompetitor): ParsedLink[] {
  const key = nameKey(picked.name);
  const links = picked.hits.map((hit) => parseLink(hit.link)).filter((link): link is ParsedLink => link !== null);
  const kept = new Map<string, ParsedLink>();
  for (const link of links) {
    const site = link.kind === 'REFERENCE' ? parseLink(new URL(link.url).origin, 'WEBSITE') : link;
    const mine = site && (site.kind !== 'WEBSITE' || nameKey(site.handle).includes(key.slice(0, 5)));
    if (site && mine && site.kind !== 'REFERENCE') kept.set(sourceKey(site), site);
  }
  return [...kept.values()].slice(0, 6);
}

/** Whether somebody tracked already is this one: the same name, or the same account. */
async function isTracked(picked: PickedCompetitor, links: readonly ParsedLink[], tracked: ReadonlySet<string>): Promise<boolean> {
  if (tracked.has(nameKey(picked.name))) return true;
  if (links.length === 0) return false;
  return (await CompetitorSourceModel.exists({ key: { $in: links.map(sourceKey) } })) !== null;
}

async function saveCandidates(businessId: string, searchId: string, picks: readonly PickedCompetitor[], tracked: readonly string[]): Promise<number> {
  const names = new Set(tracked.map(nameKey));
  const added = await inSequence(picks, async (picked) => {
    const links = linksOf(picked);
    if (await isTracked(picked, links, names)) return 0;
    const website = links.find((link) => link.kind === 'WEBSITE')?.url ?? '';
    const result = await CompetitorCandidateModel.updateOne(
      { business_id: businessId, key: nameKey(picked.name) },
      {
        $setOnInsert: {
          name: picked.name,
          city: picked.city,
          why: picked.why,
          fit_score: picked.fit_score,
          website,
          links: links.map((link) => link.url),
          snippet: (picked.hits[0]?.snippet ?? '').slice(0, 400),
          search_id: searchId,
          status: 'NEW',
        },
      },
      { upsert: true }
    );
    return result.upsertedCount;
  });
  return added.reduce((sum, count) => sum + count, 0);
}

async function searchSteps(run: RunContext, business: CompetitorBusinessDoc, searchId: string, brief: string): Promise<void> {
  const [settings, tracked] = await Promise.all([loadCompetitorSettings(), trackedNames()]);
  const plan = await run.step('plan', 'Plan the searches', () => planSearch(business, tracked, brief, searchId), { tool: 'marketing.competitor_discover', summarize: (p) => p.queries.join(' | ') });
  await CompetitorSearchModel.updateOne({ _id: searchId }, { $set: { queries: plan.queries } });
  const hits = await run.step('search', 'Search the internet', () => collect(plan), { tool: 'serper', summarize: (found) => `${found.length} results` });
  const picks = await run.step('pick', 'Pick the competitors', () => pick(business, tracked, hits, settings.candidates_per_search, searchId), { tool: 'marketing.competitor_discover', summarize: (found) => `${found.length} picked` });
  const added = await run.step('save', 'Keep the new ones', () => saveCandidates(String(business._id), searchId, picks, tracked), { summarize: (count) => `${count} new` });
  await CompetitorSearchModel.updateOne({ _id: searchId }, { $set: { status: 'DONE', found: picks.length, added, finished_at: new Date() } });
}

async function runSearch(business: CompetitorBusinessDoc, searchId: string, brief: string, actor: RunActor, trigger: 'USER' | 'SCHEDULE'): Promise<void> {
  try {
    await withRun({ workflow: 'COMPETITOR', name: `Find competitors: ${business.name}`, trigger, actor }, (run) => searchSteps(run, business, searchId, brief));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logs.server.error('competitors', 'discover', { error, search_id: searchId });
    await CompetitorSearchModel.updateOne({ _id: searchId }, { $set: { status: 'FAILED', error: message.slice(0, 500), finished_at: new Date() } });
  }
}

/** Searches a restart cut short are failed, so the one-at-a-time rule does not lock forever. */
export async function expireStaleSearches(): Promise<void> {
  await CompetitorSearchModel.updateMany(
    { status: 'RUNNING', created_at: { $lt: new Date(Date.now() - STALE_MS) } },
    { $set: { status: 'FAILED', error: 'The server restarted while this search ran. Start it again.', finished_at: new Date() } }
  );
}

export interface StartedSearch {
  id: string;
  finished: Promise<void>;
}

/** Check, record and start a search; the row comes back RUNNING and the page polls it. */
export async function startSearch(businessId: string, brief: string, actor: RunActor, trigger: 'USER' | 'SCHEDULE' = 'USER'): Promise<StartedSearch> {
  const business = await CompetitorBusinessModel.findById(businessId).lean<CompetitorBusinessDoc>();
  if (!business) return refuse('This business is no longer here.', 'NOT_FOUND');
  if (!(await serperReady())) refuse('Serper is not configured. Add the Serper API key under Marketing › Settings › Integrations.', 'NOT_CONFIGURED');
  await expireStaleSearches();
  try {
    const search = await CompetitorSearchModel.create({ business_id: businessId, brief, created_by: actor.id ?? '' });
    const id = String(search._id);
    return { id, finished: runSearch(business, id, brief, actor, trigger) };
  } catch (error) {
    if (isDuplicateKeyError(error)) return refuse('A search is already running. Wait for it to finish.', 'CONFLICT');
    throw error;
  }
}
