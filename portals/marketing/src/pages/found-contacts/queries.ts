import { gql } from '@apollo/client';

/** One found contact, the same on a member's row and in the list's own table. */
export const FOUND_CONTACT_FIELDS = gql`
  fragment FoundContactFields on FoundContact {
    id
    name
    found
    value
    via
    source
    source_name
    found_at
  }
`;

const CONTACT_MAP_FIELDS = gql`
  fragment AudienceContactMapFields on AudienceContactMap {
    list_id
    checked_at
    people
    new_people
    found {
      found
      count
    }
    sources {
      source
      count
    }
  }
`;

export const AUDIENCE_CONTACT_MAP = gql`
  query AudienceContactMap($list_id: ID!) {
    audienceContactMap(list_id: $list_id) {
      ...AudienceContactMapFields
    }
  }
  ${CONTACT_MAP_FIELDS}
`;

export const AUDIENCE_CONTACTS_TABLE = gql`
  query AudienceContactsTable($list_id: ID!, $query: TableQueryInput) {
    audienceContactsTable(list_id: $list_id, query: $query) {
      total
      rows {
        ...FoundContactFields
      }
    }
  }
  ${FOUND_CONTACT_FIELDS}
`;

export const REFRESH_AUDIENCE_CONTACTS = gql`
  mutation RefreshAudienceContacts($list_id: ID!) {
    refreshAudienceContacts(list_id: $list_id) {
      ...AudienceContactMapFields
    }
  }
  ${CONTACT_MAP_FIELDS}
`;

export const MARK_AUDIENCE_CONTACTS_SEEN = gql`
  mutation MarkAudienceContactsSeen($list_id: ID!) {
    markAudienceContactsSeen(list_id: $list_id) {
      ...AudienceContactMapFields
    }
  }
  ${CONTACT_MAP_FIELDS}
`;
