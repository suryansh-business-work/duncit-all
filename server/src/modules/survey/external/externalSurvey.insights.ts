import { GraphQLError } from 'graphql';
import type { PipelineStage } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { MULTI_TYPES, OPTION_TYPES } from './externalSurvey.constants';
import { answerText } from './externalSurvey.answers';
import { ExternalSurveyModel, ExternalSurveyResponseModel, type ExternalQuestion, type IExternalSurvey, type IExternalSurveyResponse } from './externalSurvey.model';
import { objectId } from './externalSurvey.service';

/**
 * What the Onboarding portal's survey pages chart. Every figure is counted by
 * Mongo; a rate whose denominator is 0 is null ("not enough data"), never 0.
 */

const TEXT_SAMPLES = 5;
const TEXT_SAMPLE_SCAN = 200;

export const rate = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 1000) / 1000 : null);

const avg = (values: readonly number[]): number | null =>
  values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;

/** Net Promoter Score: % promoters (9-10) minus % detractors (0-6). */
export function npsOf(scores: readonly number[]) {
  const promoters = scores.filter((n) => n >= 9).length;
  const detractors = scores.filter((n) => n <= 6).length;
  const passives = scores.length - promoters - detractors;
  const score = scores.length === 0 ? null : Math.round(((promoters - detractors) / scores.length) * 100);
  return { score, promoters, passives, detractors };
}

/** Days back from today, as a `completed_at`/`created_at` lower bound. */
export const since = (days: number, now = Date.now()) => new Date(now - Math.max(1, Math.min(days, 365)) * 86_400_000);

/** Count per app-timezone day of `field`, for the rows `match` picks. */
export function dailyPipeline(match: Record<string, unknown>, field: string): PipelineStage[] {
  return [
    { $match: match },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: getAppTimeZone() } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ];
}

interface ValueCount {
  _id: { qid: string; v: string };
  count: number;
}

function questionInsight(q: ExternalQuestion, counts: ValueCount[], stoppedAfter: number, samples: Map<string, string[]>) {
  const mine = counts.filter((c) => c._id.qid === q.qid);
  const answered = mine.reduce((sum, c) => sum + c.count, 0);
  const numbers = mine.flatMap((c) => Array.from({ length: c.count }, () => Number(c._id.v))).filter(Number.isFinite);
  const isChoice = OPTION_TYPES.has(q.type) || q.type === 'YES_NO';
  const optionCounts = isChoice
    ? (q.type === 'YES_NO' ? ['YES', 'NO'].map((v) => ({ id: v, label: v })) : q.options.map((o) => ({ id: o.oid, label: o.label }))).map((o) => ({
        id: o.id,
        label: o.label,
        count: mine.find((c) => c._id.v === o.id)?.count ?? 0,
      }))
    : [];
  return {
    qid: q.qid,
    title: q.title,
    type: q.type,
    // A multi-choice row counts picks, not people; `answered` is people for every other type.
    answered: MULTI_TYPES.has(q.type) ? optionCounts.reduce((m, o) => Math.max(m, o.count), 0) : answered,
    stopped_after: stoppedAfter,
    options: optionCounts,
    average: q.type === 'RATING' || q.type === 'NUMBER' ? avg(numbers) : null,
    nps: q.type === 'NPS' ? npsOf(numbers) : null,
    samples: samples.get(q.qid) ?? [],
  };
}

async function textSamples(surveyId: unknown, questions: readonly ExternalQuestion[]) {
  const textQs = questions.filter((q) => ['SHORT_TEXT', 'LONG_TEXT', 'EMAIL', 'PHONE', 'DATE'].includes(q.type));
  const out = new Map<string, string[]>();
  if (textQs.length === 0) return out;
  const recent = await ExternalSurveyResponseModel.find({ survey_id: surveyId, status: 'COMPLETED' })
    .sort({ completed_at: -1 })
    .limit(TEXT_SAMPLE_SCAN)
    .select('answers')
    .lean<Pick<IExternalSurveyResponse, 'answers'>[]>();
  for (const q of textQs) {
    const values = recent
      .map((r) => answerText(q, r.answers.find((a) => a.qid === q.qid)))
      .filter(Boolean)
      .slice(0, TEXT_SAMPLES);
    out.set(q.qid, values);
  }
  return out;
}

/** One survey's funnel, timing, drop-off and per-question answers. */
export async function surveyInsights(id: string, days: number) {
  const _id = objectId(id);
  const s = _id ? await ExternalSurveyModel.findById(_id).lean<IExternalSurvey>() : null;
  if (!s) throw new GraphQLError('Survey not found', { extensions: { code: 'NOT_FOUND' } });
  const match = { survey_id: s._id };
  const [statusRows, verified, duration, stopped, singles, multis, daily, samples] = await Promise.all([
    ExternalSurveyResponseModel.aggregate<{ _id: string; count: number }>([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    ExternalSurveyResponseModel.countDocuments({ ...match, email_verified: true }),
    ExternalSurveyResponseModel.aggregate<{ avg: number | null }>([
      { $match: { ...match, status: 'COMPLETED' } },
      { $group: { _id: null, avg: { $avg: '$duration_seconds' } } },
    ]),
    ExternalSurveyResponseModel.aggregate<{ _id: string | null; count: number }>([
      { $match: { ...match, status: 'IN_PROGRESS' } },
      { $group: { _id: '$last_qid', count: { $sum: 1 } } },
    ]),
    ExternalSurveyResponseModel.aggregate<ValueCount>([
      { $match: match },
      { $unwind: '$answers' },
      { $match: { 'answers.value': { $ne: null } } },
      { $group: { _id: { qid: '$answers.qid', v: '$answers.value' }, count: { $sum: 1 } } },
    ]),
    ExternalSurveyResponseModel.aggregate<ValueCount>([
      { $match: match },
      { $unwind: '$answers' },
      { $unwind: '$answers.values' },
      { $group: { _id: { qid: '$answers.qid', v: '$answers.values' }, count: { $sum: 1 } } },
    ]),
    ExternalSurveyResponseModel.aggregate<{ _id: string; count: number }>(dailyPipeline({ ...match, status: 'COMPLETED', completed_at: { $gte: since(days) } }, 'completed_at')),
    textSamples(s._id, s.questions),
  ]);
  const byStatus = (status: string) => statusRows.find((r) => r._id === status)?.count ?? 0;
  const completions = byStatus('COMPLETED');
  const starts = completions + byStatus('IN_PROGRESS');
  const counts = [...singles, ...multis];
  // Somebody who answered nothing yet has no last question; they stopped before the first.
  const stoppedAt = (qid: string | null) => stopped.find((r) => r._id === qid)?.count ?? 0;
  return {
    survey_id: String(s._id),
    views: s.views,
    starts,
    completions,
    verified,
    in_progress: byStatus('IN_PROGRESS'),
    start_rate: rate(starts, s.views),
    completion_rate: rate(completions, starts),
    verify_rate: s.mode === 'AUTH' ? rate(verified, completions) : null,
    avg_duration_seconds: duration[0]?.avg == null ? null : Math.round(duration[0].avg),
    stopped_before_first: stoppedAt(null),
    daily: daily.map((d) => ({ date: d._id, count: d.count })),
    questions: s.questions.filter((q) => q.type !== 'SECTION').map((q) => questionInsight(q, counts, stoppedAt(q.qid), samples)),
  };
}
