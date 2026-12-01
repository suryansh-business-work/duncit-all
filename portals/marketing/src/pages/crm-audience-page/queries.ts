import { gql } from '@apollo/client';
import { FOUND_CONTACT_FIELDS } from '../found-contacts/queries';

export const CRM_AUDIENCE_FIELDS = gql`
  query CrmAudienceFields {
    crmAudienceFields {
      key
      group
      kind
      ops
      lead_types
      label
      options {
        value
        label
        lead_types
      }
    }
  }
`;

const COUNTS = gql`
  fragment CrmAudienceCountFields on CrmAudienceCounts {
    total
    by_type {
      lead_type
      count
    }
    with_email
    with_whatsapp
    unique_emails
  }
`;

const LEAD = gql`
  fragment CrmAudienceLeadFields on CrmAudienceLead {
    id
    lead_type
    name
    city
    area
    lead_status
    priority
    lead_source
    assigned_to
    quality_score
    email
    phone
    last_activity_at
    created_at
  }
`;

export const CRM_AUDIENCE_PREVIEW = gql`
  query CrmAudiencePreview($definition: CrmAudienceDefinitionInput!) {
    crmAudiencePreview(definition: $definition) {
      ...CrmAudienceCountFields
    }
  }
  ${COUNTS}
`;

export const CRM_AUDIENCE_PREVIEW_TABLE = gql`
  query CrmAudiencePreviewTable($definition: CrmAudienceDefinitionInput!, $query: TableQueryInput) {
    crmAudiencePreviewTable(definition: $definition, query: $query) {
      total
      rows {
        ...CrmAudienceLeadFields
      }
    }
  }
  ${LEAD}
`;

export const CRM_AUDIENCE_COUNTS = gql`
  query CrmAudienceCounts($list_id: ID!) {
    crmAudienceCounts(list_id: $list_id) {
      ...CrmAudienceCountFields
    }
  }
  ${COUNTS}
`;

export const CRM_AUDIENCE_MEMBERS_TABLE = gql`
  query CrmAudienceMembersTable($list_id: ID!, $query: TableQueryInput) {
    crmAudienceMembersTable(list_id: $list_id, query: $query) {
      total
      rows {
        ...CrmAudienceLeadFields
        found_contacts {
          ...FoundContactFields
        }
      }
    }
  }
  ${LEAD}
  ${FOUND_CONTACT_FIELDS}
`;

export const REMOVE_CRM_AUDIENCE_MEMBERS = gql`
  mutation RemoveCrmAudienceMembers($list_id: ID!, $selection: CrmAudienceMemberSelectionInput!, $expected: Int!) {
    removeCrmAudienceMembers(list_id: $list_id, selection: $selection, expected: $expected)
  }
`;

export const CREATE_CRM_AUDIENCE_LIST = gql`
  mutation CreateCrmAudienceList($input: CrmAudienceListInput!) {
    createCrmAudienceList(input: $input) {
      id
      name
    }
  }
`;
