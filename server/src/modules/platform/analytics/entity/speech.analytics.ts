import { speechIntegration } from '@modules/ai/speech/integration/speech.integrations';
import { SPEECH_ERROR_CODES, SPEECH_PROVIDERS, SPEECH_STATUSES } from '@modules/ai/speech/speech.constants';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import type { AnalyticsWindow } from './window';
import { consoleLink } from './links';
import { splitPeriod } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  round1,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { loadSpeech, type AnalysisDay, type FeatureRow, type SpeechData, type SpeechDay } from './speech.data';

/**
 * Analytics > Speech Intelligence: how many recordings were turned into text,
 * for which features and consoles, in which languages, how much audio that was,
 * how quick and how reliable it is, and how many transcripts AI then read.
 */

const PAGE = consoleLink('tech', '/speech');
const JOBS = consoleLink('tech', '/speech/jobs');
const INTEGRATIONS = consoleLink('tech', '/speech/integrations');
const MONITORING = consoleLink('tech', '/speech/monitoring');
const STUDIO = consoleLink('tech', '/speech/studio');

const PORTAL_NAMES = new Map(PORTAL_REGISTRY.map((portal) => [portal.key, portal.name]));
/** Languages are named by the console, in the reader's own language. */
const NO_NAMES: ReadonlyMap<string, string> = new Map();

/** Audio in minutes, one decimal. */
const minutes = (ms: number) => round1(ms / 60_000);

function periodFigures(data: SpeechData, window: AnalyticsWindow) {
  const day = (valueOf: (row: SpeechDay) => number) => splitPeriod(data.days, window, valueOf);
  const analysis = (valueOf: (row: AnalysisDay) => number) => splitPeriod(data.analyses, window, valueOf);
  return {
    jobs: day((row) => row.jobs),
    completed: day((row) => row.completed),
    failed: day((row) => row.failed),
    cancelled: day((row) => row.cancelled),
    cached: day((row) => row.cached),
    audio: day((row) => row.audio_ms),
    processing: day((row) => row.processing_ms),
    wait: day((row) => row.wait_ms),
    waited: day((row) => row.waited),
    ready: analysis((row) => row.ready),
    failedAnalyses: analysis((row) => row.failed),
  };
}

type Figures = ReturnType<typeof periodFigures>;

function speechKpis(data: SpeechData, figures: Figures): AnalyticsKpi[] {
  const { jobs, completed, failed, cached, audio, processing, wait, waited, ready, failedAnalyses } = figures;
  const worse = { higherIsBetter: false };
  const slower = { ...worse, format: 'DURATION' } as const;
  const share = { ...worse, format: 'PERCENT' } as const;
  return [
    kpi('spc_jobs', jobs.now, jobs.before, { link: JOBS }),
    kpi('spc_completed', completed.now, completed.before, { link: JOBS }),
    kpi('spc_failed', failed.now, failed.before, { ...worse, link: JOBS }),
    kpi(
      'spc_failure_rate',
      pct(failed.now, failed.now + completed.now),
      pct(failed.before, failed.before + completed.before),
      { ...share, link: JOBS }
    ),
    kpi('spc_minutes', minutes(audio.now), minutes(audio.before), { format: 'DECIMAL' }),
    kpi('spc_processing_time', mean(processing.now, completed.now), mean(processing.before, completed.before), slower),
    kpi('spc_speed', pct(processing.now, audio.now), pct(processing.before, audio.before), { ...share, link: MONITORING }),
    kpi('spc_wait', mean(wait.now, waited.now), mean(wait.before, waited.before), { ...slower, link: MONITORING }),
    kpi('spc_cached', cached.now, cached.before, { link: JOBS }),
    kpi('spc_active', data.active, null, { ...worse, link: JOBS }),
    kpi('spc_analyses', ready.now, ready.before, { link: STUDIO }),
    kpi('spc_analyses_failed', failedAnalyses.now, failedAnalyses.before, { ...worse, link: STUDIO }),
  ];
}

function speechTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const results = [
    { key: 'spc_completed', values: figures.completed.series },
    { key: 'spc_failed', values: figures.failed.series },
    { key: 'spc_cancelled', values: figures.cancelled.series },
  ];
  const analyses = [
    { key: 'spc_analyses', values: figures.ready.series },
    { key: 'spc_analyses_failed', values: figures.failedAnalyses.series },
  ];
  const audio = [{ key: 'spc_minutes', values: figures.audio.series.map(minutes) }];
  return [
    trend('spc_results', window, results, 'COUNT', JOBS),
    trend('spc_minutes', window, audio, 'DECIMAL'),
    trend('spc_analyses', window, analyses, 'COUNT', STUDIO),
  ];
}

function speechBreakdowns({ mix }: SpeechData): AnalyticsBreakdown[] {
  const providers = fixedSlices([...SPEECH_PROVIDERS, 'none'], countMap(mix.providers));
  return [
    breakdown('spc_by_status', fixedSlices(SPEECH_STATUSES, countMap(mix.statuses)), { ordered: true, link: JOBS }),
    breakdown('spc_by_provider', providers, { link: INTEGRATIONS }),
    breakdown('spc_by_language', topSlices(countMap(mix.languages), NO_NAMES), { link: JOBS }),
    breakdown('spc_by_portal', topSlices(countMap(mix.portals), PORTAL_NAMES), { link: INTEGRATIONS }),
    breakdown('spc_errors', fixedSlices(SPEECH_ERROR_CODES, countMap(mix.errors)), { link: JOBS }),
  ];
}

/** Every feature that asked for a transcript, busiest first, with how its jobs went. */
function featureLeaderboard(features: readonly FeatureRow[]): AnalyticsLeaderboard {
  return {
    key: 'spc_top_features',
    columns: [
      { key: 'spc_feature_jobs', format: 'COUNT' },
      { key: 'spc_feature_completed', format: 'COUNT' },
      { key: 'spc_feature_failed', format: 'COUNT' },
      { key: 'spc_feature_minutes', format: 'DECIMAL' },
      { key: 'spc_feature_time', format: 'DURATION' },
    ],
    rows: [...features]
      .sort((a, b) => b.jobs - a.jobs || a._id.localeCompare(b._id))
      .slice(0, 10)
      .map((row) => ({
        id: row._id,
        name: speechIntegration(row._id)?.label ?? row._id,
        caption: null,
        values: [row.jobs, row.completed, row.failed, minutes(row.audio_ms), mean(row.processing_ms, row.completed)],
      })),
    link: INTEGRATIONS,
  };
}

export async function speechAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadSpeech(window);
  const figures = periodFigures(data, window);
  const sections: EntityAnalyticsSections = {
    kpis: speechKpis(data, figures),
    trends: speechTrends(figures, window),
    breakdowns: speechBreakdowns(data),
    leaderboard: featureLeaderboard(data.mix.features),
  };
  return linkEverything(sections, PAGE);
}
