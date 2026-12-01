import { subDays } from 'date-fns';
import { CompetitorBusinessModel, CompetitorItemModel, CompetitorModel, CompetitorSnapshotModel, CompetitorSourceModel, type CompetitorBusinessDoc, type CompetitorDoc, type CompetitorItemDoc } from './competitor.model';
import {
  CompetitorAnalysisModel,
  CompetitorCandidateModel,
  CompetitorScoreModel,
  CompetitorSuggestionModel,
  type CompetitorAnalysisDoc,
  type CompetitorScoreDoc,
} from './competitor.results.model';
import { noMetrics, type SubjectMetrics } from './competitor.score';
import { dayOf, scoreBusiness, weightsFor, type ScoredSubject } from './competitor.scoring';
import { loadCompetitorSettings } from './competitor.settings';
import { DIMENSIONS, type Dimension, type SourceOwner } from './competitor.types';
import { analysisView, businessView, competitorView, itemView, weightList } from './competitor.view';

/** What the Dashboard and Competitors vs Duncit draw. The scores are worked out fresh; only the trends are read back. */

const OPEN_SUGGESTIONS = ['NEW', 'PLANNED', 'IN_PROGRESS'];
const DAYS = { default: 30, min: 7, max: 180 };
const TOP_ITEMS = 8;
const HISTORY = 20;

export const windowDays = (days: number | null | undefined): number => Math.min(DAYS.max, Math.max(DAYS.min, Math.trunc(days ?? DAYS.default)));

/** Every day of the window, oldest first. */
export function daysOf(days: number, now: Date): string[] {
  return Array.from({ length: days }, (_unused, index) => dayOf(subDays(now, days - 1 - index)));
}

const numbers = (values: readonly (number | null | undefined)[]): number[] => values.filter((value): value is number => typeof value === 'number');
const mean = (values: readonly (number | null | undefined)[]): number | null => {
  const list = numbers(values);
  return list.length > 0 ? Math.round(list.reduce((sum, value) => sum + value, 0) / list.length) : null;
};
const best = (values: readonly (number | null | undefined)[]): number | null => {
  const list = numbers(values);
  return list.length > 0 ? Math.max(...list) : null;
};

const subjectView = (subject: ScoredSubject) => ({
  owner: subject.owner,
  owner_id: subject.owner_id,
  name: subject.name,
  overall: subject.overall,
  rank: subject.rank,
  coverage_pct: subject.coverage_pct,
  dimensions: subject.dimensions,
  metrics: { ...noMetrics(), ...subject.metrics },
});

/** The three lines a score chart draws: ours, the best competitor's and their average. */
export function scoreTrend(rows: readonly Pick<CompetitorScoreDoc, 'day' | 'owner' | 'overall'>[], days: readonly string[]) {
  const on = (day: string, owner: SourceOwner) => rows.filter((row) => row.day === day && row.owner === owner).map((row) => row.overall);
  return {
    days: [...days],
    own: days.map((day) => best(on(day, 'OWN'))),
    best: days.map((day) => best(on(day, 'COMPETITOR'))),
    average: days.map((day) => mean(on(day, 'COMPETITOR'))),
  };
}

/** Followers a day, ours and everyone else's together: a source counts from its last reading until its next. */
export function audienceTrend(rows: readonly { source_id: string; owner: string; day: string; followers?: number | null }[], days: readonly string[]) {
  const last = new Map<string, { owner: string; followers: number }>();
  const sorted = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  let at = 0;
  const totals = days.map((day) => {
    while (at < sorted.length && sorted[at].day <= day) {
      const row = sorted[at];
      if (typeof row.followers === 'number') last.set(row.source_id, { owner: row.owner, followers: row.followers });
      at += 1;
    }
    return sums([...last.values()]);
  });
  return { days: [...days], own: totals.map(({ own }) => own), competitors: totals.map(({ theirs }) => theirs) };
}

function sums(values: readonly { owner: string; followers: number }[]): { own: number | null; theirs: number | null } {
  const of = (owner: SourceOwner) => {
    const mine = values.filter((value) => value.owner === owner);
    return mine.length > 0 ? mine.reduce((sum, { followers }) => sum + followers, 0) : null;
  };
  return { own: of('OWN'), theirs: of('COMPETITOR') };
}

/** Each dimension for us, the competitors' average and the best of them. */
export function dimensionGaps(subjects: readonly ScoredSubject[]) {
  const scoreOf = (subject: ScoredSubject | undefined, key: Dimension) => subject?.dimensions.find((dimension) => dimension.key === key)?.score ?? null;
  const own = subjects.find((subject) => subject.owner === 'OWN');
  const others = subjects.filter((subject) => subject.owner === 'COMPETITOR');
  return DIMENSIONS.map((key) => {
    const theirs = others.map((subject) => scoreOf(subject, key));
    const top = best(theirs);
    return { key, own: scoreOf(own, key), average: mean(theirs), best: top, best_name: top === null ? '' : (others.find((subject) => scoreOf(subject, key) === top)?.name ?? '') };
  });
}

const activeBusinesses = (): Promise<CompetitorBusinessDoc[]> => CompetitorBusinessModel.find({ is_active: true }).sort({ name: 1 }).lean<CompetitorBusinessDoc[]>().exec();

/** One line per business: our score in it, the best competitor's, and what is waiting. */
async function businessRow(business: CompetitorBusinessDoc, subjects: readonly ScoredSubject[]) {
  const id = String(business._id);
  const own = subjects.find((subject) => subject.owner === 'OWN');
  const others = subjects.filter((subject) => subject.owner === 'COMPETITOR');
  const top = best(others.map(({ overall }) => overall));
  return {
    id,
    name: business.name,
    competitors: others.length,
    own_score: own?.overall ?? null,
    own_rank: own?.rank ?? null,
    ranked: subjects.filter(({ overall }) => overall !== null).length,
    average_score: mean(others.map(({ overall }) => overall)),
    best_score: top,
    best_name: top === null ? '' : (others.find(({ overall }) => overall === top)?.name ?? ''),
    open_suggestions: await CompetitorSuggestionModel.countDocuments({ business_id: id, status: { $in: OPEN_SUGGESTIONS } }),
  };
}

async function totalsFor(business: CompetitorBusinessDoc | undefined, ids: readonly string[], since: Date) {
  const id = business ? String(business._id) : '';
  const sourceScope = { removed_at: null, $or: [{ owner: 'OWN', owner_id: id }, { owner: 'COMPETITOR', owner_id: { $in: ids } }] };
  const [sources, failing_sources, new_items, candidates, open_suggestions] = await Promise.all([
    CompetitorSourceModel.countDocuments(sourceScope),
    CompetitorSourceModel.countDocuments({ ...sourceScope, is_active: true, status: { $in: ['FAILED', 'UNREADABLE'] } }),
    CompetitorItemModel.countDocuments({ owner: 'COMPETITOR', owner_id: { $in: ids }, first_seen_at: { $gte: since } }),
    CompetitorCandidateModel.countDocuments({ business_id: id, status: 'NEW' }),
    CompetitorSuggestionModel.countDocuments({ business_id: id, status: { $in: OPEN_SUGGESTIONS } }),
  ]);
  return { competitors: ids.length, sources, failing_sources, new_items, candidates, open_suggestions };
}

/** The competitors' posts that drew the most in the window. */
async function topItems(ids: readonly string[], since: Date) {
  const docs = await CompetitorItemModel.aggregate<CompetitorItemDoc>([
    { $match: { owner: 'COMPETITOR', owner_id: { $in: ids }, published_at: { $gte: since }, kind: { $in: ['POST', 'VIDEO'] } } },
    { $addFields: { pull: { $add: [{ $ifNull: ['$likes', 0] }, { $multiply: [{ $ifNull: ['$comments', 0] }, 3] }, { $divide: [{ $ifNull: ['$views', 0] }, 20] }] } } },
    { $sort: { pull: -1 } },
    { $limit: TOP_ITEMS },
  ]);
  const names = new Map((await CompetitorModel.find({ _id: { $in: [...new Set(docs.map((doc) => doc.owner_id))] } }).select('name').lean()).map(({ _id, name }) => [String(_id), name]));
  return docs.map((doc) => itemView(doc, names.get(doc.owner_id) ?? ''));
}

const audienceOf = (subjects: readonly ScoredSubject[]) => {
  const known = subjects.filter(({ metrics }) => metrics.followers !== null);
  const total = known.reduce((sum, { metrics }) => sum + (metrics.followers ?? 0), 0);
  return known
    .map(({ owner, owner_id, name, metrics }) => ({ owner, owner_id, name, followers: metrics.followers ?? 0, share_pct: total > 0 ? Math.round(((metrics.followers ?? 0) / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.followers - a.followers);
};

export async function competitorDashboard(businessId: string | null | undefined, days: number | null | undefined, now: Date = new Date()) {
  const businesses = await activeBusinesses();
  const scored = await Promise.all(businesses.map((business) => scoreBusiness(business, now)));
  const index = Math.max(0, businesses.findIndex((business) => String(business._id) === businessId));
  const business = businesses.at(index);
  const subjects = scored[index] ?? [];
  const ids = subjects.filter(({ owner }) => owner === 'COMPETITOR').map(({ owner_id }) => owner_id);
  const span = windowDays(days);
  const list = daysOf(span, now);
  const since = subDays(now, span);
  const id = business ? String(business._id) : '';
  const owners = { $or: [{ owner: 'OWN', owner_id: id }, { owner: 'COMPETITOR', owner_id: { $in: ids } }] };
  const [totals, rows, scoreRows, followerRows, kinds, items, analysis] = await Promise.all([
    totalsFor(business, ids, since),
    Promise.all(businesses.map((one, at) => businessRow(one, scored[at] ?? []))),
    CompetitorScoreModel.find({ business_id: id, day: { $gte: list[0] } }).select('day owner overall').lean(),
    CompetitorSnapshotModel.find({ ...owners, day: { $gte: list[0] } }).select('source_id owner day followers').lean(),
    CompetitorSourceModel.aggregate<{ _id: string; count: number }>([{ $match: { removed_at: null, owner: 'COMPETITOR', owner_id: { $in: ids } } }, { $group: { _id: '$kind', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }]),
    topItems(ids, since),
    CompetitorAnalysisModel.findOne({ business_id: id }).sort({ created_at: -1 }).lean<CompetitorAnalysisDoc>(),
  ]);
  return {
    business: business ? businessView(business) : null,
    businesses: rows,
    totals,
    ranking: subjects.map(subjectView),
    dimensions: dimensionGaps(subjects),
    score_trend: scoreTrend(scoreRows, list),
    audience_trend: audienceTrend(followerRows, list),
    audience: audienceOf(subjects),
    source_kinds: kinds.map(({ _id, count }) => ({ kind: _id, count })),
    top_items: items,
    latest_analysis: analysis ? analysisView(analysis) : null,
  };
}

export async function competitorComparison(business: CompetitorBusinessDoc, now: Date = new Date()) {
  const id = String(business._id);
  const [settings, subjects, analyses] = await Promise.all([
    loadCompetitorSettings(),
    scoreBusiness(business, now),
    CompetitorAnalysisModel.find({ business_id: id }).sort({ created_at: -1 }).limit(HISTORY).lean<CompetitorAnalysisDoc[]>(),
  ]);
  return {
    business: businessView(business),
    weights: weightList(weightsFor(business, settings.weights)),
    subjects: subjects.map(subjectView),
    dimensions: dimensionGaps(subjects),
    analysis: analyses[0] ? analysisView(analyses[0]) : null,
    history: analyses.map(analysisView),
  };
}

const emptyMetrics: SubjectMetrics = noMetrics();

/** One competitor: what is known, its score in each business it is in, and its trend. */
export async function competitorDetail(doc: CompetitorDoc, days: number | null | undefined, now: Date = new Date()) {
  const id = String(doc._id);
  const span = windowDays(days);
  const list = daysOf(span, now);
  const businesses = await CompetitorBusinessModel.find({ _id: { $in: doc.business_ids ?? [] } }).sort({ name: 1 }).lean<CompetitorBusinessDoc[]>();
  const scores = await Promise.all(
    businesses.map(async (business) => {
      const subjects = await scoreBusiness(business, now);
      const mine = subjects.find((subject) => subject.owner_id === id);
      const own = subjects.find((subject) => subject.owner === 'OWN');
      return {
        business_id: String(business._id),
        business_name: business.name,
        overall: mine?.overall ?? null,
        rank: mine?.rank ?? null,
        ranked: subjects.filter(({ overall }) => overall !== null).length,
        coverage_pct: mine?.coverage_pct ?? 0,
        own_score: own?.overall ?? null,
        dimensions: mine?.dimensions ?? [],
        metrics: mine?.metrics ?? emptyMetrics,
      };
    })
  );
  const followers = await CompetitorSnapshotModel.find({ owner: 'COMPETITOR', owner_id: id, day: { $gte: list[0] } }).select('source_id owner day followers').lean();
  const trend = audienceTrend(followers, list);
  return { competitor: competitorView(doc), scores, audience_trend: { days: trend.days, followers: trend.competitors } };
}

/** Every comparison of a business, newest first. */
export async function competitorAnalyses(businessId: string, limit: number | null | undefined) {
  const size = Math.min(HISTORY, Math.max(1, Math.trunc(limit ?? HISTORY)));
  const docs = await CompetitorAnalysisModel.find({ business_id: businessId }).sort({ created_at: -1 }).limit(size).lean<CompetitorAnalysisDoc[]>();
  return docs.map(analysisView);
}
