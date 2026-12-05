import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import {
  crmBlankStage,
  crmInsertOpenStage,
  crmMoveStage,
  type CrmSavedStageLike,
  type CrmStageDraft,
} from '@duncit/utils';

import type { LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import { reassignPlan, suggestionToDrafts } from './stageDrafts';
import { useLeadStagesForm } from './useLeadStagesForm';
import { useSaveLeadStages, useSuggestStages, type StageSuggestion } from './useStageActions';

/** The stage open in the editor sheet: where it sits, a snapshot of it (null while the sheet is closed), and whether it was just added. */
export interface EditingStage {
  index: number;
  stage: CrmStageDraft | null;
  isNew: boolean;
}

const CLOSED: EditingStage = { index: -1, stage: null, isNew: false };

const STAGE_FIELDS = [
  'name',
  'description',
  'exit_criteria',
  'probability',
  'target_days',
] as const;

/**
 * The Lead Stages editor for one lead type: the draft list and every change
 * to it (add, add lost, move, remove, edit in a sheet, take the AI's list),
 * then Save — which first asks where the leads of removed stages go — or
 * Discard. Nothing reaches the server before Save.
 */
export function useStagesEditor(kind: LeadKind) {
  const { t } = useTranslation();
  const data = useLeadStagesForm(kind);
  const { form, saved, load } = data;
  const actions = useSaveLeadStages(kind, load);
  const ai = useSuggestStages(kind);
  const stages = useWatch({ control: form.control, name: 'stages' });
  const errors = form.formState.errors;
  const [editing, setEditing] = useState<EditingStage>(CLOSED);
  const [removed, setRemoved] = useState<CrmSavedStageLike[]>([]);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const setStages = (next: CrmStageDraft[]) => {
    form.setValue('stages', next, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
    actions.clear();
  };

  const add = (outcome: 'OPEN' | 'LOST') => {
    const blank = crmBlankStage(outcome);
    const next = outcome === 'OPEN' ? crmInsertOpenStage(stages, blank) : [...stages, blank];
    setStages(next);
    setEditing({ index: next.indexOf(blank), stage: blank, isNew: true });
  };
  const move = (index: number, direction: -1 | 1) =>
    setStages(crmMoveStage(stages, index, direction));
  const remove = (index: number) => setStages(stages.filter((_, i) => i !== index));
  const edit = (index: number, stage: CrmStageDraft) => setEditing({ index, stage, isNew: false });
  /** Closing a stage that was just added without Done takes it away again. */
  const closeEditor = () => {
    if (editing.isNew) remove(editing.index);
    setEditing(CLOSED);
  };
  const finishEdit = (stage: CrmStageDraft) => {
    setStages(stages.map((s, i) => (i === editing.index ? stage : s)));
    setEditing(CLOSED);
  };

  const save = form.handleSubmit(async (values) => {
    const plan = reassignPlan(saved, values);
    if (!plan.covered) {
      setRemoved(plan.needed);
      form.setValue(
        'reassign',
        plan.needed.map((stage) => ({ from: stage.name, to: '' })),
      );
      setReassignOpen(true);
      return;
    }
    if (await actions.save({ ...values, reassign: plan.reassign })) setReassignOpen(false);
  });
  const closeReassign = () => {
    setReassignOpen(false);
    form.setValue('reassign', []);
  };
  const discard = () => {
    form.reset();
    actions.clear();
  };
  const applySuggestion = (suggestion: StageSuggestion) => {
    setStages(suggestionToDrafts(suggestion.stages));
    setAiOpen(false);
    ai.reset();
    actions.setNotice(t('crmFunnel.stages.ai.applied'));
  };

  /** The first rule a stage breaks, shown on its row (a duplicate name, an AI stage out of bounds). */
  const rowError = (index: number): string | undefined => {
    const stageErrors = errors.stages?.[index];
    return STAGE_FIELDS.map((field) => stageErrors?.[field]?.message).find(Boolean);
  };

  return {
    ...data,
    stages,
    listError: errors.stages?.message ?? errors.stages?.root?.message,
    rowError,
    actions,
    ai,
    editing,
    reassign: { open: reassignOpen, removed, close: closeReassign },
    aiSheet: { open: aiOpen, show: () => setAiOpen(true), close: () => setAiOpen(false) },
    add,
    move,
    remove,
    edit,
    closeEditor,
    finishEdit,
    save,
    discard,
    applySuggestion,
  };
}
