import { gql } from '@/generated/graphql';

/**
 * CRM › AI Call Prompts › Dynamic Content — the portal page's own operations:
 * the workflows (searched, or only the active ones for the AI Call sheet), one
 * workflow with its drawing, save (no id creates, an id replaces), the active
 * switch, delete, and the preview against one lead.
 */
export const CrmAppCallWorkflowsDocument = gql(`
  query CrmAppCallWorkflows($filter: CrmCallWorkflowFilter) {
    crmCallWorkflows(filter: $filter) { id name entry_conditions is_active }
  }
`);

export const CrmAppCallWorkflowDocument = gql(`
  query CrmAppCallWorkflow($id: ID!) {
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
          position { x y }
          data { label text source action stage note callback_in_hours }
        }
        edges { id source target data { condition } }
      }
    }
  }
`);

export const CrmAppSaveCallWorkflowDocument = gql(`
  mutation CrmAppSaveCallWorkflow($input: SaveCrmCallWorkflowInput!) {
    saveCrmCallWorkflow(input: $input) { id }
  }
`);

export const CrmAppSetCallWorkflowActiveDocument = gql(`
  mutation CrmAppSetCallWorkflowActive($id: ID!, $is_active: Boolean!) {
    setCrmCallWorkflowActive(id: $id, is_active: $is_active) { id is_active }
  }
`);

export const CrmAppDeleteCallWorkflowDocument = gql(`
  mutation CrmAppDeleteCallWorkflow($id: ID!) {
    deleteCrmCallWorkflow(id: $id)
  }
`);

export const CrmAppCallWorkflowPreviewDocument = gql(`
  query CrmAppCallWorkflowPreview($id: ID!, $entity_type: CrmEntityType!, $lead_id: ID!) {
    crmCallWorkflowPreview(id: $id, entity_type: $entity_type, lead_id: $lead_id) {
      data { source value }
      instructions
    }
  }
`);
