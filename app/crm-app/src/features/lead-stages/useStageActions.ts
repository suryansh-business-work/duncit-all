import { useState } from 'react';
import { toSaveCrmLeadStagesInput, type CrmLeadStagesValues } from '@duncit/forms/schemas';

import type { LeadKind } from '@/features/leads/leadKinds';
import {
  CrmAppSaveLeadStagesDocument,
  CrmAppSuggestLeadStagesDocument,
} from '@/graphql/leadStages';
import type { CrmAppSuggestLeadStagesMutation } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { stageSaveProblems, type StageProblem } from './stageErrors';
import type { SavedStage } from './useLeadStagesForm';

export type StageSuggestion = CrmAppSuggestLeadStagesMutation['suggestCrmLeadStages'];

/**
 * Save one lead type's whole stage list: on success the saved list comes back
 * (`onSaved`) and a notice says so; a refusal is worded per rule
 * (stageSaveProblems) and the draft stays as it was.
 */
export function useSaveLeadStages(
  kind: LeadKind,
  onSaved: (stages: readonly SavedStage[]) => void,
) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<StageProblem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const save = async (values: CrmLeadStagesValues): Promise<boolean> => {
    setBusy(true);
    setProblems([]);
    setNotice(null);
    try {
      const input = { ...toSaveCrmLeadStagesInput(kind, values), entity_type: kind };
      const result = await gqlRequest(CrmAppSaveLeadStagesDocument, { input });
      onSaved(result.saveCrmLeadStages);
      setNotice(t('crmFunnel.stages.saved'));
      return true;
    } catch (error) {
      setProblems(stageSaveProblems(error, t));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setProblems([]);
    setNotice(null);
  };

  return { busy, problems, notice, save, clear, setNotice };
}

/** Ask the AI for a stage list (an optional goal guides it). Nothing is saved until the person saves. */
export function useSuggestStages(kind: LeadKind) {
  const { t } = useTranslation();
  const [suggestion, setSuggestion] = useState<StageSuggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggest = async (goal: string) => {
    setLoading(true);
    setError(null);
    setSuggestion(null);
    try {
      const result = await gqlRequest(CrmAppSuggestLeadStagesDocument, {
        entity_type: kind,
        goal: goal || null,
      });
      setSuggestion(result.suggestCrmLeadStages);
    } catch (err) {
      setError(errorMessage(err, t('crmFunnel.stages.ai.failed')));
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setSuggestion(null);
    setError(null);
  };

  return { suggestion, loading, error, suggest, reset };
}
