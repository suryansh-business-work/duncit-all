import { gql } from '@apollo/client';

/** How many lists of one kind there are, for its card. */
export const AUDIENCE_KIND_COUNT = gql`
  query AudienceKindCount($kind: AudienceListKind!) {
    audienceListsTable(kind: $kind, query: { page: 1, page_size: 1 }) {
      total
    }
  }
`;
