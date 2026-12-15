import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  CrmCallWorkflow,
  CrmCallWorkflowPreview,
  CrmCallWorkflowPreviewData,
  CrmLeadSearchRow,
  MutationDeleteCrmCallWorkflowArgs,
  MutationSaveCrmCallWorkflowArgs,
  MutationSetCrmCallWorkflowActiveArgs,
  QueryCrmCallWorkflowArgs,
  QueryCrmCallWorkflowPreviewArgs,
  QueryCrmCallWorkflowsArgs,
  QuerySearchCrmLeadsArgs,
} from '@duncit/gql-types';
import type { CallWorkflowGraphDraft } from '@duncit/forms/schemas';

/**
 * CRM › AI Call Prompts › Dynamic Content: call workflows the AI follows on a
 * call. The same operations the Duncit CRM app runs; each asks only for the
 * fields its screen shows.
 */

/** A row of the Dynamic Content table. */
export type CallWorkflowRow = Pick<CrmCallWorkflow, 'id' | 'name' | 'description' | 'entry_conditions' | 'is_active' | 'updated_at'>;

/** One workflow with its drawing, as the builder edits it. */
export type CallWorkflowDoc = Pick<CrmCallWorkflow, 'id' | 'name' | 'description' | 'entry_conditions' | 'is_active'> & {
  graph: CallWorkflowGraphDraft;
};

export type CallWorkflowPreview = Pick<CrmCallWorkflowPreview, 'instructions'> & {
  data: Pick<CrmCallWorkflowPreviewData, 'source' | 'value'>[];
};

/** A lead the preview can be run against. */
export type PreviewLead = Pick<CrmLeadSearchRow, 'id' | 'entity_type' | 'name' | 'city'>;

export const CRM_CALL_WORKFLOWS: TypedDocumentNode<{ crmCallWorkflows: CallWorkflowRow[] }, QueryCrmCallWorkflowsArgs> = gql`
  query CrmCallWorkflows($filter: CrmCallWorkflowFilter) {
    crmCallWorkflows(filter: $filter) {
      id
      name
      description
      entry_conditions
      is_active
      updated_at
    }
  }
`;

/** Only the names of the active workflows: what the AI Call dialog lists. */
export const ACTIVE_CRM_CALL_WORKFLOW_NAMES: TypedDocumentNode<
  { crmCallWorkflows: Pick<CrmCallWorkflow, 'id' | 'name'>[] },
  QueryCrmCallWorkflowsArgs
> = gql`
  query ActiveCrmCallWorkflowNames($filter: CrmCallWorkflowFilter) {
    crmCallWorkflows(filter: $filter) {
      id
      name
    }
  }
`;

export const CRM_CALL_WORKFLOW: TypedDocumentNode<{ crmCallWorkflow: CallWorkflowDoc | null }, QueryCrmCallWorkflowArgs> = gql`
  query CrmCallWorkflow($id: ID!) {
    crmCallWorkflow(id: $id) {
      id
      name
      description
      entry_conditions
      is_active
      graph {
        nodes {
          id
          type
          position {
            x
            y
          }
          data {
            label
            text
            source
            action
            stage
            note
            callback_in_hours
          }
        }
        edges {
          id
          source
          target
          data {
            condition
          }
        }
      }
    }
  }
`;

export const SAVE_CRM_CALL_WORKFLOW: TypedDocumentNode<
  { saveCrmCallWorkflow: Pick<CrmCallWorkflow, 'id'> },
  MutationSaveCrmCallWorkflowArgs
> = gql`
  mutation SaveCrmCallWorkflow($input: SaveCrmCallWorkflowInput!) {
    saveCrmCallWorkflow(input: $input) {
      id
    }
  }
`;

export const SET_CRM_CALL_WORKFLOW_ACTIVE: TypedDocumentNode<
  { setCrmCallWorkflowActive: Pick<CrmCallWorkflow, 'id' | 'is_active'> },
  MutationSetCrmCallWorkflowActiveArgs
> = gql`
  mutation SetCrmCallWorkflowActive($id: ID!, $is_active: Boolean!) {
    setCrmCallWorkflowActive(id: $id, is_active: $is_active) {
      id
      is_active
    }
  }
`;

export const DELETE_CRM_CALL_WORKFLOW: TypedDocumentNode<{ deleteCrmCallWorkflow: boolean }, MutationDeleteCrmCallWorkflowArgs> = gql`
  mutation DeleteCrmCallWorkflow($id: ID!) {
    deleteCrmCallWorkflow(id: $id)
  }
`;

export const CRM_CALL_WORKFLOW_PREVIEW: TypedDocumentNode<{ crmCallWorkflowPreview: CallWorkflowPreview }, QueryCrmCallWorkflowPreviewArgs> = gql`
  query CrmCallWorkflowPreview($id: ID!, $entity_type: CrmEntityType!, $lead_id: ID!) {
    crmCallWorkflowPreview(id: $id, entity_type: $entity_type, lead_id: $lead_id) {
      instructions
      data {
        source
        value
      }
    }
  }
`;

/** The leads a preview can run against: one search across every lead type, no contact details. */
export const PREVIEW_LEAD_SEARCH: TypedDocumentNode<{ searchCrmLeads: { rows: PreviewLead[] } }, QuerySearchCrmLeadsArgs> = gql`
  query CallWorkflowPreviewLeads($input: CrmLeadSearchInput!) {
    searchCrmLeads(input: $input) {
      rows {
        id
        entity_type
        name
        city
      }
    }
  }
`;
