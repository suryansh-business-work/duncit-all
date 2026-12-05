import { crmStagesNeedingReassign, type CrmStageDraft } from '@duncit/utils';
import type { CrmLeadStagesValues } from '@duncit/forms/schemas';

import type { StageSuggestion } from './useStageActions';
import type { SavedStage } from './useLeadStagesForm';

/** The AI's stages as editor rows: a suggested stage that keeps a current one keeps its id. */
export const suggestionToDrafts = (stages: StageSuggestion['stages']): CrmStageDraft[] =>
  stages.map((stage) => ({
    id: stage.id ?? null,
    name: stage.name,
    description: stage.description,
    exit_criteria: stage.exit_criteria,
    tone: stage.tone,
    phase: stage.phase,
    outcome: stage.outcome,
    probability: stage.outcome === 'OPEN' ? stage.probability : null,
    target_days: stage.target_days,
  }));

export interface ReassignPlan {
  /** Removed stages that still hold leads (crmStagesNeedingReassign). */
  needed: ReturnType<typeof crmStagesNeedingReassign>;
  /** Whether every one of them already has a stage its leads move to. */
  covered: boolean;
  /** The moves to send: only those for stages this save removes. */
  reassign: CrmLeadStagesValues['reassign'];
}

/** What a save of these values must say about the leads of removed stages. */
export function reassignPlan(
  saved: readonly SavedStage[],
  values: CrmLeadStagesValues,
): ReassignPlan {
  const needed = crmStagesNeedingReassign(saved, values.stages);
  const names = new Set(needed.map((stage) => stage.name));
  const reassign = values.reassign.filter((move) => names.has(move.from));
  const covered = needed.every((stage) => reassign.some((move) => move.from === stage.name));
  return { needed, covered, reassign };
}
