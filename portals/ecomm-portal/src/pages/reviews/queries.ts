import { gql, type TypedDocumentNode } from '@apollo/client';
import type { ReviewStatus, StoreFeedback as Feedback } from '@duncit/gql-types';

/** One product review as the moderation table lists it. */
export interface StoreReviewRow {
  id: string;
  product_id: string;
  product_name: string;
  user_name: string;
  rating: number;
  comment: string;
  images: string[];
  seller_reply: string;
  status: ReviewStatus;
  /** The store delivered this product to the reviewer. */
  verified_buyer: boolean;
  created_at: string;
}

export const STORE_REVIEWS_TABLE = gql`
  query StoreReviewsTable($query: TableQueryInput) {
    storeReviewsTable(query: $query) {
      total
      rows {
        id
        product_id
        product_name
        user_name
        rating
        comment
        images
        seller_reply
        status
        verified_buyer
        created_at
      }
    }
  }
`;

export const REPLY_REVIEW = gql`
  mutation StoreReplyReview($id: ID!, $reply: String!) {
    storeReplyReview(id: $id, reply: $reply)
  }
`;

export const DELETE_REVIEW = gql`
  mutation StoreDeleteReview($id: ID!) {
    storeDeleteReview(id: $id)
  }
`;

export const SET_REVIEW_STATUS = gql`
  mutation StoreSetReviewStatus($id: ID!, $status: ReviewStatus!) {
    storeSetReviewStatus(id: $id, status: $status)
  }
`;

/** A review of the store itself. */
export type StoreFeedback = Omit<Feedback, '__typename'>;

export const STORE_FEEDBACK: TypedDocumentNode<{ storeAdminFeedback: StoreFeedback[] }> = gql`
  query StoreAdminFeedback {
    storeAdminFeedback {
      id
      name
      rating
      comment
      source
      status
      by_shopper
      created_at
    }
  }
`;

export const SAVE_FEEDBACK = gql`
  mutation StoreSaveFeedback($id: ID, $input: StoreFeedbackInput!) {
    storeSaveFeedback(id: $id, input: $input) {
      id
    }
  }
`;

export const SET_FEEDBACK_STATUS = gql`
  mutation StoreSetFeedbackStatus($id: ID!, $status: ReviewStatus!) {
    storeSetFeedbackStatus(id: $id, status: $status)
  }
`;

export const DELETE_FEEDBACK = gql`
  mutation StoreDeleteFeedback($id: ID!) {
    storeDeleteFeedback(id: $id)
  }
`;
