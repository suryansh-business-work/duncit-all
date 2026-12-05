import type { SaveCrmLeadStagesInput } from '@duncit/gql-types';
import type { CrmLeadStagesValues } from '@duncit/forms/schemas';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { LeadStage, LeadStageSuggestion } from '../../api/leadStages.gql';

/** The stage fields a refused save can point at. */
export type StageIssueField = 'name' | 'description' | 'exit_criteria' | 'probability' | 'target_days';

/** A refused save, read for the form: problems on one stage's field, and problems with the list as a whole. */
export interface StageSaveFailure {
  fieldIssues: { index: number; field: StageIssueField; message: string }[];
  messages: string[];
}

export interface LeadStagesFormProps {
  entityType: CrmLeadEntityType;
  /** The saved pipeline with each stage's lead count. The form starts from it and starts again from it after a save. */
  saved: readonly LeadStage[];
  /** A save is running. */
  busy?: boolean;
  /** Why the last save was refused, if it was. */
  failure?: StageSaveFailure | null;
  /** Called with the exact saveCrmLeadStages input, including where the leads of removed stages go. */
  onSave: (input: SaveCrmLeadStagesInput) => void;
  /** Asks the AI for a stage list; rejects with the server's error. Nothing is saved. */
  onSuggest: (goal: string) => Promise<LeadStageSuggestion>;
}

export type LeadStagesFormValues = CrmLeadStagesValues;
