import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { openAiGraphQLError, openAiInvalidJsonError } from '@services/openai/openai.errors';
import { appFormat } from '@utils/app-time';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_LABELS } from '@modules/crm/crm/leadModels';
import { leadFunnelService, type FunnelInput, type FunnelReport } from './leadFunnel.service';
import { leadStageService } from './leadStage.service';
import { cleanStage, STAGE_LIMITS, validateStages, type CleanStage, type StageDraft } from './leadStage.rules';

const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW'] as const;
const MAX_ACTIONS = 5;
const MAX_RISKS = 3;
const TEXT_CAP = 600;

export interface FunnelInsight {
  summary: string;
  bottleneck: string | null;
  actions: { title: string; detail: string; stage: string | null; priority: (typeof PRIORITIES)[number] }[];
  risks: string[];
  generated_at: string;
}

const text = (value: unknown, cap = TEXT_CAP): string => (typeof value === 'string' ? value.trim().slice(0, cap) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

async function askJson(promptKey: string, task: 'crm.lead_funnel_insights' | 'crm.lead_stages_suggest', vars: Record<string, string>, detail: string): Promise<Record<string, unknown>> {
  const system = await resolvePrompt(promptKey, vars);
  const res = await openaiChat({ task, detail, model: system.model, temperature: 0.2, json: true, messages: [{ role: 'system', content: system.content }] });
  if (!res.ok) throw openAiGraphQLError(res);
  try {
    const parsed: unknown = JSON.parse(res.content || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // falls through to the same invalid-answer error below
  }
  throw openAiInvalidJsonError();
}

/** What the model sees: the funnel's own numbers, nothing else about any lead. */
export function funnelContext(report: FunnelReport): string {
  return JSON.stringify({
    stages: report.stages.map((s) => ({
      name: s.name, phase: s.phase, outcome: s.outcome, in_stage_now: s.current, reached: s.reached,
      conversion_from_previous: s.conversion_from_previous, drop_off: s.drop_off, lost_from_here: s.lost_here,
      stale: s.stale, target_days: s.target_days, avg_days_in_stage: s.avg_days_in_stage, win_chance: s.probability,
    })),
    lost: report.lost,
    totals: report.totals,
    computed_bottleneck: report.bottleneck,
    by_type: report.entity_type ? undefined : report.by_type,
  });
}

export function scopeLine(input: FunnelInput): string {
  const parts = [input.entity_type ? LEAD_LABELS[input.entity_type] + 's' : 'All lead types'];
  if (input.from || input.to) parts.push(`created ${input.from ?? 'any time'} to ${input.to ?? 'today'}`);
  if (input.lead_source) parts.push(`source ${input.lead_source}`);
  if (input.city) parts.push(`city ${input.city}`);
  if (input.assigned_user_id) parts.push('one assignee');
  return parts.join(' · ');
}

/** The model's answer, kept only where it names stages that exist. */
export function parseInsight(raw: Record<string, unknown>, report: FunnelReport, now: Date): FunnelInsight {
  const names = new Set([...report.stages.map((s) => s.name), ...report.lost.map((s) => s.name)]);
  const stageOrNull = (value: unknown) => (typeof value === 'string' && names.has(value.trim()) ? value.trim() : null);
  const summary = text(raw.summary);
  if (!summary) throw openAiInvalidJsonError();
  const actions = list(raw.actions)
    .map((a) => (a && typeof a === 'object' ? (a as Record<string, unknown>) : {}))
    .map((a) => ({
      title: text(a.title, 120),
      detail: text(a.detail),
      stage: stageOrNull(a.stage),
      priority: PRIORITIES.find((p) => p === a.priority) ?? 'MEDIUM',
    }))
    .filter((a) => a.title)
    .slice(0, MAX_ACTIONS);
  return {
    summary,
    bottleneck: stageOrNull(raw.bottleneck) ?? report.bottleneck,
    actions,
    risks: list(raw.risks).map((r) => text(r, 240)).filter(Boolean).slice(0, MAX_RISKS),
    generated_at: now.toISOString(),
  };
}

/** A suggested list that passes the same rules as a save, or the model's answer is refused. */
export function parseSuggestion(raw: Record<string, unknown>, current: { id: string; name: string }[]): { stages: CleanStage[]; reason: string } {
  const drafts: StageDraft[] = list(raw.stages).map((s) => {
    const o = s && typeof s === 'object' ? (s as Record<string, unknown>) : {};
    const name = text(o.name, STAGE_LIMITS.name + 20);
    return {
      id: current.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? null,
      name,
      description: text(o.description, STAGE_LIMITS.description),
      exit_criteria: text(o.exit_criteria, STAGE_LIMITS.exitCriteria),
      tone: text(o.tone, 20),
      phase: text(o.phase, 20),
      outcome: text(o.outcome, 20),
      probability: typeof o.probability === 'number' ? Math.round(o.probability) : null,
      target_days: typeof o.target_days === 'number' ? Math.round(o.target_days) : null,
    };
  });
  if (validateStages(drafts).length) throw openAiInvalidJsonError();
  return { stages: drafts.map(cleanStage), reason: text(raw.reason) };
}

export const leadFunnelAi = {
  async insights(input: FunnelInput, now = new Date()): Promise<FunnelInsight> {
    const report = await leadFunnelService.funnel(input, now);
    const raw = await askJson(
      'crm.lead_funnel.insights',
      'crm.lead_funnel_insights',
      { scope: scopeLine(input), now: appFormat(now, "EEEE, yyyy-MM-dd'T'HH:mm:ssxxx"), funnel: funnelContext(report) },
      `${input.entity_type ?? 'ALL'} funnel`,
    );
    return parseInsight(raw, report, now);
  },

  async suggestStages(entityType: CrmLeadEntityType, goal: string | null | undefined) {
    const trimmedGoal = (goal ?? '').trim();
    if (trimmedGoal.length > STAGE_LIMITS.goal) {
      throw leadStageService.stageError(`The goal is longer than ${STAGE_LIMITS.goal} characters.`, 'GOAL_TOO_LONG', { field: 'goal' });
    }
    const [stages, counts] = await Promise.all([leadStageService.list(entityType), leadStageService.leadCounts(entityType)]);
    const raw = await askJson(
      'crm.lead_stages.suggest',
      'crm.lead_stages_suggest',
      {
        lead_kind: `${LEAD_LABELS[entityType]}s`,
        current: stages.map((s, i) => `${i + 1}. ${s.name} (${s.outcome}, ${counts.get(s.name) ?? 0} leads)`).join('\n'),
        goal: trimmedGoal || '(none given)',
        limits: `${STAGE_LIMITS.minStages} to ${STAGE_LIMITS.maxStages} stages; names up to ${STAGE_LIMITS.name} characters and each used once; at least one OPEN stage; exactly one WON stage`,
      },
      `${entityType} stages`,
    );
    return parseSuggestion(raw, stages);
  },
};
