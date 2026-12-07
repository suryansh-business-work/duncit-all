import { SurveyResponseModel } from '../survey.model';
import { LeadSurveyEntryModel } from '../leadSurveyEntry.model';
import { ExternalSurveyModel, ExternalSurveyResponseModel } from './externalSurvey.model';
import { dailyPipeline, rate, since } from './externalSurvey.insights';

/**
 * The Survey Dashboard: external (duncit.com) and internal (onboarding) survey
 * activity over the last N days, side by side. Survey counts and views are all
 * time; everything else is the window.
 */

const TOP_SURVEYS = 5;
const TOP_SOURCES = 8;

type Counted = { _id: string | null; count: number };

const countBy = (model: typeof ExternalSurveyResponseModel, match: Record<string, unknown>, field: string, limit?: number) =>
  model.aggregate<Counted>([
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    ...(limit ? [{ $limit: limit }] : []),
  ]);

const named = (rows: Counted[]) => rows.map((r) => ({ key: r._id ?? '', count: r.count }));

/** Merge two daily series into one row per date. */
function mergeDaily(external: Counted[], internal: Counted[]) {
  const dates = [...new Set([...external, ...internal].map((d) => String(d._id)))].sort((a, b) => a.localeCompare(b));
  const pick = (rows: Counted[], date: string) => rows.filter((r) => r._id === date).reduce((sum, r) => sum + r.count, 0);
  return dates.map((date) => ({ date, external: pick(external, date), internal: pick(internal, date) }));
}

export async function surveyDashboard(days: number) {
  const from = since(days);
  const inWindow = { created_at: { $gte: from } };
  const completedInWindow = { status: 'COMPLETED', completed_at: { $gte: from } };
  const [statusRows, views, starts, completions, verified, duration, extDaily, appDaily, leadDaily, byKind, leadBySource, byAudience, byDevice, bySource, top] =
    await Promise.all([
      ExternalSurveyModel.aggregate<Counted>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      ExternalSurveyModel.aggregate<{ total: number }>([{ $group: { _id: null, total: { $sum: '$views' } } }]),
      ExternalSurveyResponseModel.countDocuments(inWindow),
      ExternalSurveyResponseModel.countDocuments(completedInWindow),
      ExternalSurveyResponseModel.countDocuments({ email_verified: true, verified_at: { $gte: from } }),
      ExternalSurveyResponseModel.aggregate<{ avg: number | null }>([{ $match: completedInWindow }, { $group: { _id: null, avg: { $avg: '$duration_seconds' } } }]),
      ExternalSurveyResponseModel.aggregate<Counted>(dailyPipeline(completedInWindow, 'completed_at')),
      SurveyResponseModel.aggregate<Counted>(dailyPipeline({ submitted_at: { $gte: from } }, 'submitted_at')),
      LeadSurveyEntryModel.aggregate<Counted>(dailyPipeline({ filled: true, submitted_at: { $gte: from } }, 'submitted_at')),
      SurveyResponseModel.aggregate<Counted>([{ $match: { submitted_at: { $gte: from } } }, { $group: { _id: '$kind', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      LeadSurveyEntryModel.aggregate<Counted>([{ $match: { filled: true, submitted_at: { $gte: from } } }, { $group: { _id: '$source', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      countBy(ExternalSurveyResponseModel, completedInWindow, 'audience'),
      countBy(ExternalSurveyResponseModel, inWindow, 'tracking.device'),
      countBy(ExternalSurveyResponseModel, inWindow, 'tracking.utm_source', TOP_SOURCES),
      ExternalSurveyResponseModel.aggregate<{ _id: unknown; count: number }>([
        { $match: completedInWindow },
        { $group: { _id: '$survey_id', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: TOP_SURVEYS },
      ]),
    ]);
  const surveys = await ExternalSurveyModel.find({ _id: { $in: top.map((t) => t._id) } })
    .select('title audience mode status views')
    .lean<{ _id: unknown; title: string; audience: string; mode: string; status: string; views?: number }[]>();
  const byStatus = (status: string) => statusRows.find((r) => r._id === status)?.count ?? 0;
  const internalTotal = byKind.reduce((sum, r) => sum + r.count, 0) + leadBySource.reduce((sum, r) => sum + r.count, 0);
  return {
    days,
    external: {
      surveys: statusRows.reduce((sum, r) => sum + r.count, 0),
      published: byStatus('PUBLISHED'),
      drafts: byStatus('DRAFT'),
      closed: byStatus('CLOSED'),
      views: views[0]?.total ?? 0,
      starts,
      completions,
      verified,
      completion_rate: rate(completions, starts),
      avg_duration_seconds: duration[0]?.avg == null ? null : Math.round(duration[0].avg),
    },
    internal: {
      responses: internalTotal,
      app_responses: byKind.reduce((sum, r) => sum + r.count, 0),
      lead_responses: leadBySource.reduce((sum, r) => sum + r.count, 0),
      by_kind: named(byKind),
      lead_by_source: named(leadBySource),
    },
    daily: mergeDaily(extDaily, [...appDaily, ...leadDaily]),
    by_audience: named(byAudience),
    by_device: named(byDevice),
    by_source: named(bySource),
    top_surveys: top.map((t) => {
      const s = surveys.find((x) => String(x._id) === String(t._id));
      return {
        id: String(t._id),
        title: s?.title ?? '',
        audience: s?.audience ?? '',
        mode: s?.mode ?? '',
        status: s?.status ?? '',
        views: s?.views ?? 0,
        completions: t.count,
      };
    }),
  };
}
