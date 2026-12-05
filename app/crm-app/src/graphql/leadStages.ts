import { gql } from '@/generated/graphql';

/** CRM › Leads › Settings › Lead Stages — one lead type's pipeline, with the leads in each stage. */
export const CrmAppLeadStagesDocument = gql(`
  query CrmAppLeadStages($entity_type: CrmEntityType!) {
    crmLeadStages(entity_type: $entity_type) {
      id name description exit_criteria tone phase outcome probability target_days lead_count
    }
  }
`);

/** Replaces the whole list; removed stages that hold leads move as `reassign` says. */
export const CrmAppSaveLeadStagesDocument = gql(`
  mutation CrmAppSaveLeadStages($input: SaveCrmLeadStagesInput!) {
    saveCrmLeadStages(input: $input) {
      id name description exit_criteria tone phase outcome probability target_days lead_count
    }
  }
`);

/** An AI-suggested list for review; nothing is saved. */
export const CrmAppSuggestLeadStagesDocument = gql(`
  mutation CrmAppSuggestLeadStages($entity_type: CrmEntityType!, $goal: String) {
    suggestCrmLeadStages(entity_type: $entity_type, goal: $goal) {
      reason
      stages { id name description exit_criteria tone phase outcome probability target_days }
    }
  }
`);
