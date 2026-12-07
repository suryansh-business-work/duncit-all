/**
 * CRM › Leads › CRM Leads Funnel and CRM › Leads › Settings › Lead Stages:
 * the framework-free half shared by the CRM portal (MUI) and the Duncit CRM
 * app (Tamagui) — stage vocabularies, how wide each funnel step is drawn, the
 * Marketing / Sales brackets, list editing and which removed stages still hold
 * leads. The limits mirror the server's leadStage.rules.ts; change both.
 */

export const CRM_STAGE_TONES = ['PRIMARY', 'INFO', 'ACCENT', 'SECONDARY', 'WARNING', 'SUCCESS', 'ERROR', 'NEUTRAL'] as const;
export type CrmStageTone = (typeof CRM_STAGE_TONES)[number];
export const CRM_STAGE_PHASES = ['MARKETING', 'SALES'] as const;
export type CrmStagePhase = (typeof CRM_STAGE_PHASES)[number];
export const CRM_STAGE_OUTCOMES = ['OPEN', 'WON', 'LOST'] as const;
export type CrmStageOutcome = (typeof CRM_STAGE_OUTCOMES)[number];

export const CRM_STAGE_LIMITS = {
  minStages: 2,
  maxStages: 20,
  name: 40,
  description: 240,
  exitCriteria: 500,
  maxTargetDays: 365,
  goal: 600,
} as const;

/** The narrowest a funnel step is drawn, as a percentage of the widest, so its label still fits. */
export const CRM_FUNNEL_MIN_WIDTH = 34;

export interface CrmFunnelStepLike {
  reached: number;
  phase: string;
}

/**
 * Each step's width (percent of the widest): proportional to how many leads
 * reached it, never narrower than CRM_FUNNEL_MIN_WIDTH and never wider than the
 * step above. With no leads at all the funnel is drawn as an even taper.
 */
export function crmFunnelWidths(steps: readonly CrmFunnelStepLike[]): number[] {
  return crmFunnelSteps(steps).map((step) => step.width);
}

/** The steps as given, each with its width (see crmFunnelWidths) attached, so a chart never looks a width up by position. */
export function crmFunnelSteps<T extends CrmFunnelStepLike>(steps: readonly T[]): (T & { width: number })[] {
  const top = steps[0]?.reached ?? 0;
  const span = 100 - CRM_FUNNEL_MIN_WIDTH;
  if (top <= 0) {
    const last = Math.max(steps.length - 1, 1);
    return steps.map((step, i) => ({ ...step, width: Math.round(100 - (span * i) / last) }));
  }
  let previous = 100;
  return steps.map((step) => {
    previous = Math.min(previous, Math.round(CRM_FUNNEL_MIN_WIDTH + (span * Math.max(step.reached, 0)) / top));
    return { ...step, width: previous };
  });
}

export interface CrmFunnelPhaseGroup {
  phase: string;
  /** First and last step index the bracket spans, inclusive. */
  from: number;
  to: number;
}

/** Runs of consecutive steps on the same funnel half — the brackets drawn beside the funnel. */
export function crmFunnelPhaseGroups(steps: readonly Pick<CrmFunnelStepLike, 'phase'>[]): CrmFunnelPhaseGroup[] {
  const groups: CrmFunnelPhaseGroup[] = [];
  steps.forEach((step, i) => {
    const last = groups.at(-1);
    if (last?.phase === step.phase) last.to = i;
    else groups.push({ phase: step.phase, from: i, to: i });
  });
  return groups;
}

/** A 0..1 rate as a whole percentage, or null when there is nothing to divide. */
export const crmFunnelPercent = (rate: number | null | undefined): number | null =>
  rate === null || rate === undefined || Number.isNaN(rate) ? null : Math.round(rate * 100);

export interface CrmStageDraft {
  id: string | null;
  name: string;
  description: string;
  exit_criteria: string;
  tone: CrmStageTone;
  phase: CrmStagePhase;
  outcome: CrmStageOutcome;
  probability: number | null;
  target_days: number | null;
}

const OUTCOME_TONE: Readonly<Record<CrmStageOutcome, CrmStageTone>> = { OPEN: 'PRIMARY', WON: 'SUCCESS', LOST: 'ERROR' };

/** A blank stage of the given outcome, ready for the editor. */
export const crmBlankStage = (outcome: CrmStageOutcome = 'OPEN'): CrmStageDraft => ({
  id: null,
  name: '',
  description: '',
  exit_criteria: '',
  tone: OUTCOME_TONE[outcome],
  phase: 'SALES',
  outcome,
  probability: outcome === 'OPEN' ? 50 : null,
  target_days: outcome === 'OPEN' ? 7 : null,
});

/** Where a new open stage goes: after the last open stage, so Won and Lost stay at the end. */
export function crmInsertOpenStage<T extends { outcome: string }>(stages: readonly T[], stage: T): T[] {
  const at = stages.map((s) => s.outcome).lastIndexOf('OPEN') + 1;
  return [...stages.slice(0, at), stage, ...stages.slice(at)];
}

/** The list with stage `index` moved one place up (-1) or down (+1); unchanged at either end. */
export function crmMoveStage<T>(stages: readonly T[], index: number, direction: -1 | 1): T[] {
  const to = index + direction;
  if (index < 0 || index >= stages.length || to < 0 || to >= stages.length) return stages.slice();
  const next = stages.slice();
  next.splice(to, 0, ...next.splice(index, 1));
  return next;
}

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export interface CrmSavedStageLike {
  id: string;
  name: string;
  lead_count: number;
}

/**
 * Saved stages the draft removes while leads still sit in them — the ones the
 * save must say where to move. A stage re-added under the same name keeps its
 * leads and is not listed.
 */
export function crmStagesNeedingReassign(saved: readonly CrmSavedStageLike[], draft: readonly Pick<CrmStageDraft, 'id' | 'name'>[]): CrmSavedStageLike[] {
  const keptIds = new Set(draft.map((s) => s.id).filter(Boolean));
  const draftNames = new Set(draft.map((s) => key(s.name)).filter(Boolean));
  return saved.filter((s) => s.lead_count > 0 && !keptIds.has(s.id) && !draftNames.has(key(s.name)));
}

/**
 * The statuses a lead may no longer be given: every stage before the one it is
 * saved in. A lead only moves forward through its pipeline, and the server
 * refuses an earlier stage too (leadStage.service.ts). Empty for a new lead, or
 * when the saved status is not one of the list (a stage renamed away).
 */
export function crmEarlierStatuses(statuses: readonly string[], saved: string | null | undefined): string[] {
  const at = saved ? statuses.findIndex((s) => key(s) === key(saved)) : -1;
  return at > 0 ? statuses.slice(0, at) : [];
}

/** The issue codes the server answers a refused save with, and the copy key each is shown with. */
export const CRM_STAGE_ISSUE_KEYS: Readonly<Record<string, string>> = {
  TOO_FEW: 'crmFunnel.stages.validation.tooFew',
  TOO_MANY: 'crmFunnel.stages.validation.tooMany',
  NAME_REQUIRED: 'crmFunnel.stages.validation.nameRequired',
  NAME_TOO_LONG: 'crmFunnel.stages.validation.nameTooLong',
  NAME_DUPLICATE: 'crmFunnel.stages.validation.nameDuplicate',
  DESCRIPTION_TOO_LONG: 'crmFunnel.stages.validation.descriptionTooLong',
  EXIT_CRITERIA_TOO_LONG: 'crmFunnel.stages.validation.exitCriteriaTooLong',
  BAD_PROBABILITY: 'crmFunnel.stages.validation.probability',
  BAD_TARGET_DAYS: 'crmFunnel.stages.validation.targetDays',
  NO_OPEN: 'crmFunnel.stages.validation.noOpen',
  WON_COUNT: 'crmFunnel.stages.validation.wonCount',
  CLOSED_BEFORE_OPEN: 'crmFunnel.stages.validation.closedBeforeOpen',
  STAGE_HAS_LEADS: 'crmFunnel.stages.validation.hasLeads',
  TOO_MANY_LEADS: 'crmFunnel.stages.validation.tooManyLeads',
};

/** The saved stages as editor rows (lead counts dropped). */
export const crmStagesToDrafts = (stages: readonly (CrmStageDraft & { id: string })[]): CrmStageDraft[] =>
  stages.map(({ id, name, description, exit_criteria, tone, phase, outcome, probability, target_days }) => ({
    id,
    name,
    description,
    exit_criteria,
    tone,
    phase,
    outcome,
    probability: outcome === 'OPEN' ? probability : null,
    target_days,
  }));
