/**
 * CRM lead stages: the pipeline each lead type moves through, edited in CRM ›
 * Leads › Settings › Lead Stages and drawn as CRM › Leads › CRM Leads Funnel.
 *
 * PURE on purpose (no imports): the validation here is the one the save
 * mutation, the MCP tool and both clients apply. The limits are mirrored in
 * `@duncit/forms/schemas` crm-lead-stages.ts (the portal's and the CRM app's
 * form) — change both together.
 */

export const STAGE_OUTCOMES = ['OPEN', 'WON', 'LOST'] as const;
export type StageOutcome = (typeof STAGE_OUTCOMES)[number];

/** Which half of the funnel a stage belongs to — the brackets beside the funnel. */
export const STAGE_PHASES = ['MARKETING', 'SALES'] as const;
export type StagePhase = (typeof STAGE_PHASES)[number];

/** Design-system tones a stage may be drawn in; each client maps them to its theme's palette. */
export const STAGE_TONES = ['PRIMARY', 'INFO', 'ACCENT', 'SECONDARY', 'WARNING', 'SUCCESS', 'ERROR', 'NEUTRAL'] as const;
export type StageTone = (typeof STAGE_TONES)[number];

export const STAGE_LIMITS = {
  minStages: 2,
  maxStages: 20,
  name: 40,
  description: 240,
  exitCriteria: 500,
  maxTargetDays: 365,
  goal: 600,
} as const;

export interface StageDraft {
  id?: string | null;
  name: string;
  description?: string | null;
  exit_criteria?: string | null;
  tone: string;
  phase: string;
  outcome: string;
  probability?: number | null;
  target_days?: number | null;
}

export interface CleanStage {
  id: string | null;
  name: string;
  description: string;
  exit_criteria: string;
  tone: StageTone;
  phase: StagePhase;
  outcome: StageOutcome;
  probability: number;
  target_days: number | null;
}

/** A problem with a stage list, keyed so every client can show it in its own words. */
export interface StageIssue {
  code:
    | 'TOO_FEW'
    | 'TOO_MANY'
    | 'NAME_REQUIRED'
    | 'NAME_TOO_LONG'
    | 'NAME_DUPLICATE'
    | 'DESCRIPTION_TOO_LONG'
    | 'EXIT_CRITERIA_TOO_LONG'
    | 'BAD_TONE'
    | 'BAD_PHASE'
    | 'BAD_OUTCOME'
    | 'BAD_PROBABILITY'
    | 'BAD_TARGET_DAYS'
    | 'NO_OPEN'
    | 'WON_COUNT'
    | 'CLOSED_BEFORE_OPEN';
  index: number | null;
  message: string;
}

const isOneOf = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);
const isWhole = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

/** Lower-cased and space-collapsed: "Follow-up" and " follow-UP " are the same stage. */
export const stageKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

function fieldIssues(stage: StageDraft, index: number): StageIssue[] {
  const issues: StageIssue[] = [];
  const at = (code: StageIssue['code'], message: string) => issues.push({ code, index, message: `Stage ${index + 1}: ${message}` });
  const name = stage.name.trim();
  if (!name) at('NAME_REQUIRED', 'a name is required.');
  if (name.length > STAGE_LIMITS.name) at('NAME_TOO_LONG', `the name is longer than ${STAGE_LIMITS.name} characters.`);
  if ((stage.description ?? '').trim().length > STAGE_LIMITS.description) at('DESCRIPTION_TOO_LONG', `the description is longer than ${STAGE_LIMITS.description} characters.`);
  if ((stage.exit_criteria ?? '').trim().length > STAGE_LIMITS.exitCriteria) at('EXIT_CRITERIA_TOO_LONG', `the exit criteria are longer than ${STAGE_LIMITS.exitCriteria} characters.`);
  if (!isOneOf(STAGE_TONES, stage.tone)) at('BAD_TONE', `the colour must be one of ${STAGE_TONES.join(', ')}.`);
  if (!isOneOf(STAGE_PHASES, stage.phase)) at('BAD_PHASE', `the funnel half must be MARKETING or SALES.`);
  if (!isOneOf(STAGE_OUTCOMES, stage.outcome)) at('BAD_OUTCOME', 'the outcome must be OPEN, WON or LOST.');
  if (stage.outcome === 'OPEN' && stage.probability != null && !isWhole(stage.probability, 0, 100)) at('BAD_PROBABILITY', 'the win chance must be a whole number from 0 to 100.');
  if (stage.target_days != null && !isWhole(stage.target_days, 1, STAGE_LIMITS.maxTargetDays)) at('BAD_TARGET_DAYS', `the days in stage must be a whole number from 1 to ${STAGE_LIMITS.maxTargetDays}.`);
  return issues;
}

function listIssues(stages: StageDraft[]): StageIssue[] {
  const issues: StageIssue[] = [];
  const whole = (code: StageIssue['code'], message: string) => issues.push({ code, index: null, message });
  if (stages.length < STAGE_LIMITS.minStages) whole('TOO_FEW', `A pipeline needs at least ${STAGE_LIMITS.minStages} stages.`);
  if (stages.length > STAGE_LIMITS.maxStages) whole('TOO_MANY', `A pipeline can have at most ${STAGE_LIMITS.maxStages} stages.`);
  if (!stages.some((s) => s.outcome === 'OPEN')) whole('NO_OPEN', 'At least one stage must be an open (working) stage.');
  if (stages.filter((s) => s.outcome === 'WON').length !== 1) whole('WON_COUNT', 'Exactly one stage must be the Won stage.');
  const lastOpen = stages.map((s) => s.outcome).lastIndexOf('OPEN');
  const firstClosed = stages.findIndex((s) => s.outcome !== 'OPEN');
  if (firstClosed !== -1 && firstClosed < lastOpen) whole('CLOSED_BEFORE_OPEN', 'Won and Lost stages must come after every open stage.');
  const seen = new Map<string, number>();
  stages.forEach((stage, index) => {
    const key = stageKey(stage.name);
    if (!key) return;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, index);
    else issues.push({ code: 'NAME_DUPLICATE', index, message: `Stage ${index + 1}: "${stage.name.trim()}" is already stage ${first + 1}.` });
  });
  return issues;
}

/** Every problem with a stage list, in list order; empty when it can be saved. */
export function validateStages(stages: StageDraft[]): StageIssue[] {
  return [...listIssues(stages), ...stages.flatMap((stage, index) => fieldIssues(stage, index))];
}

/** Won is always a 100% chance and Lost 0%; an open stage without one counts as 0. */
export const probabilityFor = (outcome: StageOutcome, probability: number | null | undefined): number => {
  if (outcome === 'WON') return 100;
  if (outcome === 'LOST') return 0;
  return probability ?? 0;
};

/** A valid draft as it is stored: trimmed text, closed stages on the SALES half, no target days on a closed stage. */
export function cleanStage(stage: StageDraft): CleanStage {
  const outcome = stage.outcome as StageOutcome;
  const open = outcome === 'OPEN';
  return {
    id: stage.id ?? null,
    name: stage.name.trim().replace(/\s+/g, ' '),
    description: (stage.description ?? '').trim(),
    exit_criteria: (stage.exit_criteria ?? '').trim(),
    tone: stage.tone as StageTone,
    phase: open ? (stage.phase as StagePhase) : 'SALES',
    outcome,
    probability: probabilityFor(outcome, stage.probability),
    target_days: open ? (stage.target_days ?? null) : null,
  };
}
