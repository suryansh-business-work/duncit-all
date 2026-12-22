import { gql } from '@/generated/graphql';

/** The header search's records, one group per kind of record — the CRM portal's header search reads the same. */
export const CrmAppGlobalSearchDocument = gql(`
  query CrmAppGlobalSearch($query: String!, $per_group: Int) {
    globalSearch(query: $query, per_group: $per_group) {
      text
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
    }
  }
`);

/** Ask AI: a question in plain words, turned into searches the person's roles already allow. */
export const CrmAppGlobalSearchAiDocument = gql(`
  query CrmAppGlobalSearchAi($question: String!, $per_group: Int) {
    globalSearchAi(question: $question, per_group: $per_group) {
      question
      interpreted
      summary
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
    }
  }
`);
