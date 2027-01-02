import { gql } from '@apollo/client';

/** Someone who signed up for the newsletter on the pet store. */
export interface StoreSubscriberRow {
  id: string;
  email: string;
  unsubscribed_at: string | null;
  created_at: string;
}

export const STORE_SUBSCRIBERS_TABLE = gql`
  query StoreNewsletterSubscribersTable($query: TableQueryInput) {
    storeNewsletterSubscribersTable(query: $query) {
      total
      rows {
        id
        email
        unsubscribed_at
        created_at
      }
    }
  }
`;
