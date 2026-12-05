import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import type { MutationSaveCrmLeadStagesArgs, MutationSuggestCrmLeadStagesArgs, SaveCrmLeadStagesInput } from '@duncit/gql-types';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { CrmLeadEntityType } from '../../api/crm.types';
import { LEAD_STAGES, SAVE_LEAD_STAGES, SUGGEST_LEAD_STAGES, type LeadStage, type LeadStageSuggestion } from '../../api/leadStages.gql';
import { readStageFailure, type StageSaveFailure } from '../../forms/lead-stages';

/**
 * Save and AI-suggest for one lead type's stages. A save writes the answered
 * pipeline straight into the stages query and refreshes the lead forms' status
 * lists (crmLeadConfig) and an open funnel, which all read the stage names.
 */
export function useLeadStagesActions(entityType: CrmLeadEntityType) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<StageSaveFailure | null>(null);
  const [saveMutation, { loading: saving }] = useMutation<{ saveCrmLeadStages: LeadStage[] }, MutationSaveCrmLeadStagesArgs>(SAVE_LEAD_STAGES, {
    refetchQueries: ['CrmLeadConfig', 'CrmLeadFunnel'],
    update: (cache, { data }) => {
      if (!data) return;
      cache.writeQuery({ query: LEAD_STAGES, variables: { entity_type: entityType }, data: { crmLeadStages: data.saveCrmLeadStages } });
    },
  });
  const [suggestMutation] = useMutation<{ suggestCrmLeadStages: LeadStageSuggestion }, MutationSuggestCrmLeadStagesArgs>(SUGGEST_LEAD_STAGES);

  const save = async (input: SaveCrmLeadStagesInput) => {
    setFailure(null);
    try {
      const { data } = await saveMutation({ variables: { input } });
      // An answer without the saved stages is not a save: say so instead of "Stages saved."
      if (!data) {
        logs.portal.crm.warn('LeadStagesSettings', 'save', { reason: 'no data in the answer' });
        setFailure({ fieldIssues: [], messages: [t('crmFunnel.portal.noAnswer')] });
        return;
      }
      notifySuccess(t('crmFunnel.stages.saved'));
    } catch (error) {
      logs.portal.crm.warn('LeadStagesSettings', 'save', { error });
      setFailure(readStageFailure(error, t));
    }
  };

  const suggest = async (goal: string): Promise<LeadStageSuggestion> => {
    const { data } = await suggestMutation({ variables: { entity_type: entityType, goal: goal || null } });
    // The dialog shows a rejection as the AI's failure, so an empty answer is never an empty suggestion.
    if (!data) throw new Error(t('crmFunnel.portal.noAnswer'));
    return data.suggestCrmLeadStages;
  };

  return { save, suggest, saving, failure };
}
