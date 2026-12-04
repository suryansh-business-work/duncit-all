import { logs } from '@observability/log';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { AppEventModel } from '../../appEvent.model';
import { scopePeriod } from '../../product/product.filter';
import { clickstreamEventMatch, type ClickstreamScope } from '../analytics/clickstreamFilter';
import { confidenceOf } from './clickstreamInsights';

/**
 * Root cause analysis for a failure — an error code, an error event, a failed
 * action. Statistical first: which platforms, versions, screens, networks and
 * devices are over-represented among the failures compared with all activity
 * of the same period (lift), and which steps most often came just before. Then,
 * only while the AI Root Cause switch is on, an AI reading of those facts.
 *
 * Everything returned is correlation. The answer says so, and the AI is told
 * to say "likely" and never "caused".
 */

const MAX_FAILURES = 5_000;
const MAX_TRAILS = 200;
const MIN_LIFT = 1.5;
const MIN_COUNT = 5;

const DIMENSIONS: ReadonlyArray<{ key: string; field: string }> = [
  { key: 'platform', field: '$platform' },
  { key: 'app_version', field: '$app_version' },
  { key: 'screen', field: '$screen_name' },
  { key: 'previous_screen', field: '$previous_screen' },
  { key: 'device_type', field: '$device_type' },
  { key: 'os_version', field: '$os_version' },
  { key: 'network', field: '$micro.network_type' },
];

export interface RootCauseTarget {
  event_name?: string | null;
  error_code?: string | null;
  action_status?: string | null;
}

function failureMatch(scope: ClickstreamScope, target: RootCauseTarget): Record<string, unknown> {
  const match: Record<string, unknown> = clickstreamEventMatch(scope);
  if (target.event_name) match.event_name = target.event_name;
  if (target.error_code) match['micro.error_code'] = target.error_code;
  if (target.action_status) match['micro.action_status'] = target.action_status;
  if (!target.event_name && !target.error_code && !target.action_status) match.event_name = { $in: ['render_error', 'app_crash', 'network_failure', 'navigation_failed'] };
  return match;
}

async function shares(match: Record<string, unknown>, field: string): Promise<Map<string, number>> {
  const rows = await AppEventModel.aggregate<{ _id: string | null; count: number }>([
    { $match: match },
    { $group: { _id: field, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 50 },
  ]).allowDiskUse(true);
  return new Map(rows.map((row) => [String(row._id ?? ''), row.count]));
}

async function factors(scope: ClickstreamScope, failMatch: Record<string, unknown>, failures: number) {
  const baseMatch = { ...clickstreamEventMatch(scope), event_name: 'screen_view' };
  const baseTotal = await AppEventModel.countDocuments(baseMatch);
  const out = [];
  for (const dimension of DIMENSIONS) {
    const [fail, base] = await Promise.all([shares(failMatch, dimension.field), shares(baseMatch, dimension.field)]);
    for (const [value, count] of fail) {
      if (!value || count < MIN_COUNT) continue;
      const failShare = count / failures;
      const baseShare = baseTotal > 0 ? (base.get(value) ?? 0) / baseTotal : 0;
      const lift = baseShare > 0 ? failShare / baseShare : null;
      if (lift !== null && lift < MIN_LIFT) continue;
      out.push({ dimension: dimension.key, value, failures: count, failure_share: failShare, baseline_share: baseShare, lift, confidence: confidenceOf(count) });
    }
  }
  return out.sort((a, b) => (b.lift ?? 99) - (a.lift ?? 99)).slice(0, 15);
}

/** The steps most often seen just before a failure, in the same session. */
const TRAIL_LOOKBACK_MS = 30 * 60_000;
const MAX_TRAIL_EVENTS = 20_000;

type Step = { session_id: string; occurred_at: Date; event_name: string; screen_name: string; element_id: string };

const stepLabel = (step: Step) => `${step.event_name}@${step.screen_name}${step.element_id ? `#${step.element_id}` : ''}`;

async function precedingSteps(failMatch: Record<string, unknown>) {
  const sample = await AppEventModel.find(failMatch).sort({ occurred_at: -1 }).limit(MAX_TRAILS).select('session_id occurred_at').lean();
  if (sample.length === 0) return [];
  const times = sample.map((failure) => failure.occurred_at.getTime());
  // One read for every sampled session's recent events, not one per failure.
  const steps = await AppEventModel.find({
    session_id: { $in: [...new Set(sample.map((failure) => failure.session_id))] },
    occurred_at: { $gte: new Date(Math.min(...times) - TRAIL_LOOKBACK_MS), $lte: new Date(Math.max(...times)) },
  })
    .sort({ occurred_at: 1 })
    .limit(MAX_TRAIL_EVENTS)
    .select('session_id occurred_at event_name screen_name element_id')
    .lean<Step[]>();
  const bySession = new Map<string, Step[]>();
  for (const step of steps) {
    const list = bySession.get(step.session_id);
    if (list) list.push(step);
    else bySession.set(step.session_id, [step]);
  }
  const counts = new Map<string, number>();
  for (const failure of sample) {
    const before = (bySession.get(failure.session_id) ?? []).filter((step) => step.occurred_at < failure.occurred_at).slice(-3);
    const trail = before.map(stepLabel).join(' > ');
    if (trail) counts.set(trail, (counts.get(trail) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([trail, count]) => ({ trail, count }));
}

async function aiReading(facts: Record<string, unknown>): Promise<{ summary: string; hypotheses: string[]; next_steps: string[] } | null> {
  try {
    const [system, user] = await Promise.all([
      resolvePrompt('clickstream.root_cause'),
      resolvePrompt('clickstream.root_cause.user', { facts: JSON.stringify(facts) }),
    ]);
    const res = await openaiChat({
      task: 'platform.clickstream_root_cause',
      detail: 'Clickstream root cause',
      model: system.model,
      temperature: 0.2,
      json: true,
      messages: [
        { role: 'system', content: system.content },
        { role: 'user', content: user.content },
      ],
    });
    if (!res.ok) {
      logs.server.warn('clickstream', 'rootCauseAi', { code: res.code, msg: res.message });
      return null;
    }
    const parsed = JSON.parse(res.content) as Record<string, unknown>;
    const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 5) : []);
    return { summary: typeof parsed.summary === 'string' ? parsed.summary : '', hypotheses: list(parsed.hypotheses), next_steps: list(parsed.next_steps) };
  } catch (error) {
    logs.server.error('clickstream', 'rootCauseAi', { error, msg: 'AI root cause reading failed' });
    return null;
  }
}

export async function rootCauseAnalysis(scope: ClickstreamScope, target: RootCauseTarget, withAi: boolean) {
  const failMatch = failureMatch(scope, target);
  const failures = await AppEventModel.countDocuments(failMatch);
  const capped = Math.min(failures, MAX_FAILURES);
  const [found, trails] = failures > 0 ? await Promise.all([factors(scope, failMatch, failures), precedingSteps(failMatch)]) : [[], []];
  const facts = { period: scopePeriod(scope.product), target, failures, factors: found, preceding_steps: trails };
  return {
    ...facts,
    sampled_failures: capped,
    note: 'Over-represented factors and common preceding steps are correlations, not confirmed causes.',
    ai: withAi && failures > 0 ? await aiReading(facts) : null,
  };
}
