import { gql } from '@apollo/client';

/** Only the fields a result row shows: the title, the line under it, where it opens. */
const GROUPS = `
  groups {
    provider
    portal
    portal_name
    entity_key
    entity_label
    total
    hits { id provider portal title subtitle path url }
  }
  searched
  skipped
  failed
`;

export const GLOBAL_SEARCH = gql`
  query GlobalSearch($query: String!, $per_group: Int) {
    globalSearch(query: $query, per_group: $per_group) {
      text
      ${GROUPS}
    }
  }
`;

export const GLOBAL_SEARCH_AI = gql`
  query GlobalSearchAi($question: String!, $per_group: Int) {
    globalSearchAi(question: $question, per_group: $per_group) {
      question
      interpreted
      summary
      ${GROUPS}
    }
  }
`;
