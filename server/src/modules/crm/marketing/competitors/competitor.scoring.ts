import { differenceInCalendarDays, parseISO, subDays } from 'date-fns';
import { appFormat } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { CompetitorBusinessModel, CompetitorModel, CompetitorSnapshotModel, CompetitorSourceModel, type CompetitorBusinessDoc, type CompetitorSourceDoc } from './competitor.model';
import { CompetitorScoreModel } from './competitor.results.model';
import { ranksOf, scoreSubjects, storedMetrics, subjectMetrics, type SourceFigures, type SubjectMetrics, type SubjectScore } from './competitor.score';
import { loadCompetitorSettings } from './competitor.settings';
import { DIMENSIONS, type DimensionWeights, type SourceKind, type SourceOwner } from './competitor.types';

/**
 * The scores of one business: Duncit's own sources and every active competitor
 * in it, measured together and kept once a day. The last row of each is the
 * current score; the rows before it are the trend.
 */
const GROWTH_DAYS = 30;
/** The day read for growth may be up to this far from 30 days ago; older figures would overstate it. */
const GROWTH_SLACK_DAYS = 10;

export const dayOf = (date: Date): string => appFormat(date, 'yyyy-MM-dd');

/** A business's own weights, else those of Settings. */
export function weightsFor(business: Pick<CompetitorBusinessDoc, 'weights'>, defaults: DimensionWeights): DimensionWeights {
  const own = business.weights as Partial<DimensionWeights> | null | undefined;
  const weights = { ...defaults };
  if (!own) return weights;
  for (const key of DIMENSIONS) weights[key] = own[key] ?? 0;
  return weights;
}

/** Followers about a month ago per source, from the day's row nearest to it. */
async function followersBefore(sourceIds: readonly string[], now: Date): Promise<Map<string, number>> {
  const rows = await CompetitorSnapshotModel.find({
    source_id: { $in: sourceIds },
    day: { $gte: dayOf(subDays(now, GROWTH_DAYS + GROWTH_SLACK_DAYS)), $lte: dayOf(subDays(now, GROWTH_DAYS - GROWTH_SLACK_DAYS)) },
    followers: { $ne: null },
  })
    .sort({ day: 1 })
    .select('source_id day followers')
    .lean();
  const wanted = parseISO(dayOf(subDays(now, GROWTH_DAYS)));
  const nearest = new Map<string, { away: number; followers: number }>();
  for (const row of rows) {
    const away = Math.abs(differenceInCalendarDays(parseISO(row.day), wanted));
    const kept = nearest.get(row.source_id);
    if (!kept || away < kept.away) nearest.set(row.source_id, { away, followers: row.followers ?? 0 });
  }
  return new Map([...nearest].map(([id, { followers }]) => [id, followers]));
}

/** The figures of one subject's sources that were read. */
function figuresOf(sources: readonly CompetitorSourceDoc[], before: Map<string, number>): SourceFigures[] {
  return sources.map((source) => ({
    kind: source.kind as SourceKind,
    metrics: storedMetrics(source.metrics),
    followers_before: before.get(String(source._id)) ?? null,
  }));
}

export interface ScoredSubject extends SubjectScore {
  owner: SourceOwner;
  owner_id: string;
  name: string;
  rank: number | null;
  metrics: SubjectMetrics;
}

/** Everyone in a business, measured and ranked: Duncit first, then the competitors by name. */
export async function scoreBusiness(business: CompetitorBusinessDoc, now: Date): Promise<ScoredSubject[]> {
  const businessId = String(business._id);
  const [settings, competitors] = await Promise.all([
    loadCompetitorSettings(),
    CompetitorModel.find({ business_ids: businessId, status: 'ACTIVE' }).sort({ name: 1 }).select('name').lean(),
  ]);
  const competitorIds = competitors.map(({ _id }) => String(_id));
  const sources = await CompetitorSourceModel.find({
    is_active: true,
    last_synced_at: { $ne: null },
    $or: [
      { owner: 'OWN', owner_id: businessId },
      { owner: 'COMPETITOR', owner_id: { $in: competitorIds } },
    ],
  }).lean<CompetitorSourceDoc[]>();
  const before = await followersBefore(sources.map(({ _id }) => String(_id)), now);
  const of = (owner: SourceOwner, id: string) => subjectMetrics(figuresOf(sources.filter((source) => source.owner === owner && source.owner_id === id), before));
  const subjects = [
    { owner: 'OWN' as const, owner_id: businessId, name: business.name, metrics: of('OWN', businessId) },
    ...competitors.map(({ _id, name }) => ({ owner: 'COMPETITOR' as const, owner_id: String(_id), name, metrics: of('COMPETITOR', String(_id)) })),
  ];
  const scores = scoreSubjects(subjects.map(({ metrics }) => metrics), weightsFor(business, settings.weights));
  const ranks = ranksOf(scores.map(({ overall }) => overall));
  return subjects.map((subject, index) => ({ ...subject, ...scores[index], rank: ranks[index] }));
}

/** Work a business's scores out again and keep them as today's. */
export async function refreshScores(businessId: string, now: Date = new Date()): Promise<ScoredSubject[]> {
  const business = await CompetitorBusinessModel.findById(businessId).lean<CompetitorBusinessDoc>();
  if (!business) return [];
  const subjects = await scoreBusiness(business, now);
  const day = dayOf(now);
  await Promise.all(
    subjects.map(({ owner, owner_id, ...rest }) => CompetitorScoreModel.updateOne({ business_id: businessId, owner, owner_id, day }, { $set: rest }, { upsert: true }))
  );
  // Someone no longer tracked is out of today's ranking; the days before stay as they were.
  await CompetitorScoreModel.deleteMany({ business_id: businessId, day, owner: 'COMPETITOR', owner_id: { $nin: subjects.map(({ owner_id }) => owner_id) } });
  await saveLastScores(subjects);
  return subjects;
}

/** The score on the competitor's own row, which the table sorts by. */
async function saveLastScores(subjects: readonly ScoredSubject[]): Promise<void> {
  const competitors = subjects.filter(({ owner }) => owner === 'COMPETITOR');
  if (competitors.length === 0) return;
  await CompetitorModel.bulkWrite(
    competitors.map(({ owner_id, overall }) => ({ updateOne: { filter: { _id: owner_id }, update: { $set: { last_score: overall } } } }))
  );
}

/** Today's scores for every business these competitors are in. */
export async function refreshScoresOf(businessIds: readonly string[], now: Date = new Date()): Promise<void> {
  await inSequence([...new Set(businessIds)], (id) => refreshScores(id, now));
}
