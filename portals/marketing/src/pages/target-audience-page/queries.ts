import { gql } from '@apollo/client';
import { FOUND_CONTACT_FIELDS } from '../found-contacts/queries';

/** Every column the audience table renders. Shared so the whole-audience view
 * and a saved list's members can never drift into two different row shapes. */
const AUDIENCE_MEMBER_FIELDS = gql`
  fragment AudienceMemberFields on AudienceMember {
    id
    full_name
    email
    phone
    age
    city
    state
    zone
    pincode
    country
    locale
    status
    roles
    email_verified
    phone_verified
    whatsapp_reachable
    push_platforms
    last_login_provider
    last_login_at
    created_at
  }
`;

export const AUDIENCE_TABLE = gql`
  query AudienceTable($query: TableQueryInput) {
    audienceTable(query: $query) {
      total
      rows {
        ...AudienceMemberFields
      }
    }
  }
  ${AUDIENCE_MEMBER_FIELDS}
`;

/** Who is in one saved list right now — its criteria plus its hand-picked
 * people, unioned by the server. */
export const AUDIENCE_LIST_MEMBERS_TABLE = gql`
  query AudienceListMembersTable($list_id: ID!, $query: TableQueryInput) {
    audienceListMembersTable(list_id: $list_id, query: $query) {
      total
      rows {
        ...AudienceMemberFields
        found_contacts {
          ...FoundContactFields
        }
      }
    }
  }
  ${AUDIENCE_MEMBER_FIELDS}
  ${FOUND_CONTACT_FIELDS}
`;

/**
 * Who may still be added to a list: the audience minus its current members.
 * The server subtracts them, not the dialog — a picker filtering a page of 25
 * against the ids it happens to know would still offer everybody on page 2.
 *
 * Only the four fields the picker shows; it has no use for push platforms or
 * login history.
 */
export const AUDIENCE_LIST_CANDIDATES = gql`
  query AudienceListCandidates($list_id: ID!, $query: TableQueryInput) {
    audienceListCandidatesTable(list_id: $list_id, query: $query) {
      total
      rows {
        id
        full_name
        email
        phone
      }
    }
  }
`;

export const AUDIENCE_LIST_FIELDS = gql`
  fragment AudienceListFields on AudienceList {
    id
    kind
    mode
    lead_types
    members_synced_at
    name
    description
    owner
    owner_user_id
    search
    manual_member_count
    excluded_member_count
    member_count
    created_at
    filters {
      field
      op
      value
      values
    }
  }
`;

export const AUDIENCE_LISTS_TABLE = gql`
  query AudienceListsTable($query: TableQueryInput, $kind: AudienceListKind) {
    audienceListsTable(query: $query, kind: $kind) {
      total
      rows {
        ...AudienceListFields
        contact_map {
          list_id
          people
          new_people
        }
      }
    }
  }
  ${AUDIENCE_LIST_FIELDS}
`;

export const AUDIENCE_LIST = gql`
  query AudienceList($id: ID!) {
    audienceList(id: $id) {
      ...AudienceListFields
      crm_match
      crm_groups {
        match
        rules {
          field
          op
          value
          values
        }
      }
    }
  }
  ${AUDIENCE_LIST_FIELDS}
`;

export const AUDIENCE_LIST_OWNERS = gql`
  query AudienceListOwners {
    audienceListOwners {
      id
      name
      email
      is_admin
    }
  }
`;

export const CREATE_AUDIENCE_LIST = gql`
  mutation CreateAudienceList($input: AudienceListInput!) {
    createAudienceList(input: $input) {
      id
      name
    }
  }
`;

export const DUPLICATE_AUDIENCE_LIST = gql`
  mutation DuplicateAudienceListAsFixed($id: ID!, $name: String!) {
    duplicateAudienceListAsFixed(id: $id, name: $name) {
      id
      name
    }
  }
`;

export const ADD_AUDIENCE_LIST_MEMBERS = gql`
  mutation AddAudienceListMembers($id: ID!, $user_ids: [ID!]!) {
    addAudienceListMembers(id: $id, user_ids: $user_ids) {
      id
      manual_member_count
      excluded_member_count
      member_count
    }
  }
`;

export const REMOVE_AUDIENCE_LIST_MEMBER = gql`
  mutation RemoveAudienceListMember($id: ID!, $user_id: ID!) {
    removeAudienceListMember(id: $id, user_id: $user_id) {
      id
      manual_member_count
      excluded_member_count
      member_count
    }
  }
`;

export const DELETE_AUDIENCE_LIST = gql`
  mutation DeleteAudienceList($id: ID!) {
    deleteAudienceList(id: $id)
  }
`;

export const AUDIENCE_FILTER_OPTIONS = gql`
  query AudienceFilterOptions {
    audienceFilterOptions {
      interests {
        id
        name
      }
      roles
    }
  }
`;
