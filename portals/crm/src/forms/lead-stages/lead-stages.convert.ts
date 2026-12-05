import { crmStagesToDrafts, type CrmSavedStageLike, type CrmStageDraft } from '@duncit/utils';
import type { LeadStage, LeadStageDraft } from '../../api/leadStages.gql';
import type { LeadStagesFormValues } from './lead-stages.types';

/** The saved pipeline as editor rows. */
export const draftsFromSaved = (saved: readonly LeadStage[]): CrmStageDraft[] =>
  crmStagesToDrafts(saved.map((stage) => ({ ...stage, target_days: stage.target_days ?? null })));

/** An AI-suggested pipeline as editor rows; a suggested stage with an id keeps that saved stage (and its leads). */
export const draftsFromSuggestion = (stages: readonly LeadStageDraft[]): CrmStageDraft[] =>
  stages.map((stage) => ({
    id: stage.id ?? null,
    name: stage.name,
    description: stage.description,
    exit_criteria: stage.exit_criteria,
    tone: stage.tone,
    phase: stage.phase,
    outcome: stage.outcome,
    probability: stage.outcome === 'OPEN' ? stage.probability : null,
    target_days: stage.target_days ?? null,
  }));

/**
 * Where the leads of each removed stage go: one row per stage that needs it,
 * keeping a target already picked while that target is still in the list.
 */
export function reassignRows(needing: readonly CrmSavedStageLike[], values: LeadStagesFormValues): LeadStagesFormValues['reassign'] {
  const names = new Set(values.stages.map((stage) => stage.name.trim()));
  return needing.map((stage) => {
    const picked = values.reassign.find((row) => row.from === stage.name)?.to ?? '';
    return { from: stage.name, to: names.has(picked) ? picked : '' };
  });
}
