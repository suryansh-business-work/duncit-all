import { createHash } from 'node:crypto';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import type { RunContext } from '../runs/marketingRun.service';
import { askForJson, stringList, text } from '../social/social.llm';
import { contextText, fenced, itemLine, itemsOf, sourcesText } from './competitor.context';
import { ownKnowledge } from './competitor.intel';
import { CompetitorBusinessModel, CompetitorModel, type CompetitorBusinessDoc, type CompetitorDoc, type CompetitorItemDoc } from './competitor.model';
import { CompetitorAnalysisModel, CompetitorSuggestionModel } from './competitor.results.model';
import { refreshScores, type ScoredSubject } from './competitor.scoring';
import type { CompetitorSettings } from './competitor.settings';
import { LEVELS, LIMITS, SUGGESTION_AREAS, type Level, type SuggestionArea } from './competitor.types';

/**
 * Competitors vs Duncit for one business: the scores, then the AI's comparison,
 * then its suggestions. Both are asked to name evidence by number; a number that
 * was never given is dropped, so every point a person reads opens the post or
 * page it rests on.
 */
const MAX_COMPETITORS = 12;
const EVIDENCE_EACH = 7;
const OURS_LIMIT = 7000;
const THEIRS_LIMIT = 24_000;
const POINTS = 10;
const ENTRIES = 5;
const IMPACT_RANK: Record<Level, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

export interface Evidence {
  label: string;
  url: string;
}

/** What a [C1] or [C1-3] in an answer stands for. */
export interface References {
  competitors: Map<string, string>;
  evidence: Map<string, Evidence>;
}

const refOf = (value: string): string => value.replaceAll(/[[\]\s]/g, '').toUpperCase();

export const competitorIdsOf = (value: unknown, refs: References): string[] => [
  ...new Set(stringList(value, 20).map((ref) => refs.competitors.get(refOf(ref)) ?? '').filter(Boolean)),
];

export const evidenceOf = (value: unknown, refs: References): Evidence[] =>
  [...new Set(stringList(value, 20).map(refOf))].map((ref) => refs.evidence.get(ref)).filter((found): found is Evidence => found !== undefined);

const areaOf = (value: unknown): SuggestionArea => SUGGESTION_AREAS.find((area) => area === text(value).toUpperCase()) ?? 'OTHER';
const levelOf = (value: unknown): Level => LEVELS.find((level) => level === text(value).toUpperCase()) ?? 'MEDIUM';
const words = (value: unknown, limit: number): string => text(value).slice(0, limit);
const entries = (value: unknown): string[] => stringList(value, ENTRIES).map((entry) => entry.trim().slice(0, 300));

export const businessText = (business: CompetitorBusinessDoc): string =>
  [
    `${business.name}: ${business.description || 'no description yet'}`,
    (business.keywords ?? []).length > 0 ? `Keywords: ${(business.keywords ?? []).join(', ')}` : '',
    (business.cities ?? []).length > 0 ? `Cities: ${(business.cities ?? []).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

const scoreText = (subject: ScoredSubject | undefined): string => {
  if (!subject || subject.overall === null) return 'Score: not measured';
  const parts = subject.dimensions.map(({ key, score }) => `${key.toLowerCase()} ${score ?? 'not measured'}`);
  return `Score ${subject.overall}/100, rank ${subject.rank ?? '-'}: ${parts.join(', ')}`;
};

/** The posts that did best beside the newest ones: what worked, and what is happening now. */
export function strongestItems(items: readonly CompetitorItemDoc[], limit: number): CompetitorItemDoc[] {
  const pull = (item: CompetitorItemDoc) => (item.likes ?? 0) + (item.comments ?? 0) * 3 + (item.views ?? 0) / 20;
  const best = [...items].sort((a, b) => pull(b) - pull(a)).slice(0, Math.ceil(limit / 2));
  const newest = items.filter((item) => !best.includes(item)).slice(0, limit - best.length);
  return [...best, ...newest];
}

interface Sides {
  ours: string;
  theirs: string;
  evidence: string;
  refs: References;
}

async function ourSide(business: CompetitorBusinessDoc, score: ScoredSubject | undefined): Promise<string> {
  const id = String(business._id);
  const [sources, items, knowledge] = await Promise.all([sourcesText('OWN', id), itemsOf('OWN', id, 25), ownKnowledge(business)]);
  const body = [scoreText(score), sources, items.map((item) => itemLine(item)).join('\n'), knowledge ? `From our own shared files:\n${knowledge}` : ''].filter(Boolean).join('\n\n');
  return fenced('duncit', body.slice(0, OURS_LIMIT));
}

async function theirSide(competitors: readonly CompetitorDoc[], subjects: readonly ScoredSubject[]): Promise<Omit<Sides, 'ours'>> {
  const refs: References = { competitors: new Map(), evidence: new Map() };
  const full: string[] = [];
  const brief: string[] = [];
  const read = await Promise.all(competitors.map((competitor) => itemsOf('COMPETITOR', String(competitor._id))));
  for (const [index, competitor] of competitors.entries()) {
    const id = String(competitor._id);
    const ref = `C${index + 1}`;
    refs.competitors.set(ref, id);
    const items = strongestItems(read[index] ?? [], EVIDENCE_EACH);
    const lines = items.map((item, at) => {
      const name = `${ref}-${at + 1}`;
      refs.evidence.set(name, { label: `${competitor.name}: ${(item.title || item.text).slice(0, 100)}`, url: item.url });
      return itemLine(item, name);
    });
    const score = scoreText(subjects.find((subject) => subject.owner_id === id));
    full.push([`[${ref}] ${competitor.name}`, score, contextText(competitor.context), ...lines].filter(Boolean).join('\n'));
    brief.push([`[${ref}] ${competitor.name}`, ...lines].join('\n'));
  }
  return { theirs: fenced('competitors', full.join('\n\n').slice(0, THEIRS_LIMIT)), evidence: fenced('competitors', brief.join('\n\n').slice(0, THEIRS_LIMIT)), refs };
}

export function pointsOf(value: unknown, refs: References) {
  return (Array.isArray(value) ? value : [])
    .slice(0, POINTS)
    .map((raw) => {
      const point = (raw ?? {}) as Record<string, unknown>;
      return {
        area: areaOf(point.area),
        title: words(point.title, 160),
        competitors_do: words(point.competitors_do, 600),
        we_do: words(point.we_do, 600),
        gap: words(point.gap, 600),
        recommendation: words(point.recommendation, 600),
        impact: levelOf(point.impact),
        competitor_ids: competitorIdsOf(point.competitors, refs),
        evidence: evidenceOf(point.evidence, refs),
      };
    })
    .filter((point) => point.title !== '');
}

const SMALL_WORDS = new Set('a an the to of in on at for and or with our your every each'.split(' '));

/** The same idea said again reads as the same key: its words and numbers, in order, without the small ones. */
export function suggestionKey(title: string): string {
  const all = title.toLowerCase().replaceAll(/[^\p{L}\p{M}\p{N}]+/gu, ' ').split(' ').filter(Boolean);
  const telling = all.filter((word) => !SMALL_WORDS.has(word));
  const said = (telling.length > 0 ? telling : all).join(' ');
  return createHash('sha256').update(said).digest('hex').slice(0, 32);
}

export interface SuggestionDraft {
  title: string;
  detail: string;
  why: string;
  area: SuggestionArea;
  impact: Level;
  effort: Level;
  competitor_ids: string[];
  evidence: Evidence[];
}

export function suggestionsOf(value: unknown, refs: References, limit: number): SuggestionDraft[] {
  return (Array.isArray(value) ? value : [])
    .slice(0, limit)
    .map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        title: words(item.title, LIMITS.suggestion_title),
        detail: words(item.detail, LIMITS.suggestion_detail),
        why: words(item.why, 600),
        area: areaOf(item.area),
        impact: levelOf(item.impact),
        effort: levelOf(item.effort),
        competitor_ids: competitorIdsOf(item.competitors, refs),
        evidence: evidenceOf(item.evidence, refs),
      };
    })
    .filter((suggestion) => suggestion.title !== '');
}

/** New ideas are added; one the team already has, in any state, is only counted again. */
export async function saveSuggestions(businessId: string, drafts: readonly SuggestionDraft[], createdBy: string): Promise<number> {
  const now = new Date();
  const saved = await inSequence(drafts, (draft) =>
    CompetitorSuggestionModel.updateOne(
      { business_id: businessId, key: suggestionKey(draft.title) },
      {
        $inc: { times_suggested: 1 },
        $set: { last_suggested_at: now },
        $setOnInsert: { ...draft, impact_rank: IMPACT_RANK[draft.impact], status: 'NEW', origin: 'FOUND', created_by: createdBy },
      },
      { upsert: true, setDefaultsOnInsert: false }
    ).exec()
  );
  return saved.reduce((sum, { upsertedCount }) => sum + upsertedCount, 0);
}

export const impactRank = (impact: Level): number => IMPACT_RANK[impact];

async function suggest(business: CompetitorBusinessDoc, points: ReturnType<typeof pointsOf>, sides: Sides, limit: number): Promise<SuggestionDraft[]> {
  const existing = await CompetitorSuggestionModel.find({ business_id: String(business._id) }).sort({ created_at: -1 }).limit(60).select('title').lean();
  const answer = await askForJson({
    task: 'marketing.competitor_suggest',
    systemKey: 'competitors.suggest',
    userKey: 'competitors.suggest.user',
    variables: {
      business: businessText(business),
      comparison: points.map((point) => `${point.area}: ${point.title}. Competitors: ${point.competitors_do} Duncit: ${point.we_do} Gap: ${point.gap}`).join('\n') || 'none',
      evidence: sides.evidence,
      existing: existing.map(({ title }) => title).join('\n') || 'none',
      limit: String(limit),
    },
    detail: `business ${String(business._id)}`,
    maxTokens: 3000,
  });
  return suggestionsOf(answer.suggestions, sides.refs, limit);
}

/** The whole comparison as steps of a run. Answers the analysis's id, or '' when there is nobody to compare with. */
export async function analyseBusiness(run: RunContext, businessId: string, settings: CompetitorSettings, createdBy: string): Promise<string> {
  const business = await CompetitorBusinessModel.findById(businessId).lean<CompetitorBusinessDoc>();
  if (!business) return '';
  const subjects = await run.step('score', 'Score everyone', () => refreshScores(businessId), { summarize: (scored) => `${scored.length} scored` });
  const competitors = await CompetitorModel.find({ business_ids: businessId, status: 'ACTIVE', last_synced_at: { $ne: null } }).sort({ last_score: -1 }).limit(MAX_COMPETITORS).lean<CompetitorDoc[]>();
  if (competitors.length === 0) return '';
  const own = subjects.find((subject) => subject.owner === 'OWN');
  const sides: Sides = { ours: await ourSide(business, own), ...(await theirSide(competitors, subjects)) };
  const answer = await run.step(
    'compare',
    'Compare with the competitors',
    () =>
      askForJson({
        task: 'marketing.competitor_compare',
        systemKey: 'competitors.compare',
        userKey: 'competitors.compare.user',
        variables: { business: businessText(business), ours: sides.ours, competitors: sides.theirs },
        detail: `business ${businessId}`,
        maxTokens: 4000,
      }),
    { tool: 'marketing.competitor_compare', summarize: (result) => words(result.headline, 200) }
  );
  const points = pointsOf(answer.points, sides.refs);
  const analysis = await CompetitorAnalysisModel.create({
    business_id: businessId,
    headline: words(answer.headline, 300),
    summary: words(answer.summary, 2000),
    points,
    strengths: entries(answer.strengths),
    weaknesses: entries(answer.weaknesses),
    opportunities: entries(answer.opportunities),
    threats: entries(answer.threats),
    own_score: own?.overall ?? null,
    scores: subjects.filter((subject) => subject.owner === 'COMPETITOR').map(({ owner_id, name, overall }) => ({ owner_id, name, overall })),
    run_id: run.id,
    created_by: createdBy,
  });
  const added = await addSuggestions(run, business, points, sides, settings.suggestions_per_analysis, createdBy);
  await CompetitorAnalysisModel.updateOne({ _id: analysis._id }, { $set: { suggestion_count: added } });
  return String(analysis._id);
}

/** The suggestions are worth having on top of a comparison, never worth losing it for. */
async function addSuggestions(run: RunContext, business: CompetitorBusinessDoc, points: ReturnType<typeof pointsOf>, sides: Sides, limit: number, createdBy: string): Promise<number> {
  try {
    return await run.step('suggest', 'Suggest what to do', async () => saveSuggestions(String(business._id), await suggest(business, points, sides, limit), createdBy), {
      tool: 'marketing.competitor_suggest',
      summarize: (count) => `${count} new`,
    });
  } catch (error) {
    logs.server.warn('competitors', 'suggest', { error, business_id: String(business._id) });
    return 0;
  }
}
