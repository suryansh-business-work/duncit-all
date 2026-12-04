import { gql } from '@apollo/client';

/**
 * The GraphQL behind the Host apply flow (category → that category's survey →
 * Host Request) — moved here from mWeb's survey-gate / host-apply pages so
 * mWeb and the Partners portal send the very same operations. The operation
 * names are unchanged, so the server's allowlists and Ask Duncit's
 * app-operations registry see nothing new.
 */

export type {
  ActiveSurvey,
  CategoryLevel,
  CategoryOption,
  SurveyKind,
  SurveyQuestion,
  SurveyQuestionType,
} from '@duncit/onboarding';

export interface SubmitHostRequestInput {
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
  survey_id?: string | null;
  answers?: { qid: string; value?: string | null; values?: string[] }[];
}

export interface SubmitHostRequestData {
  submitHostRequest: { id: string; request_no: string; status: string };
}

export const CATEGORIES = gql`
  query SurveyGateCategories($level: CategoryLevel!, $parent_id: ID) {
    categories(filter: { level: $level, parent_id: $parent_id }) {
      id name level parent_id is_active sort_order
    }
  }
`;

export const ACTIVE_SURVEY_FOR = gql`
  query ActiveSurveyFor($kind: SurveyKind!, $super_category_id: ID, $category_id: ID, $sub_category_id: ID) {
    activeSurveyFor(kind: $kind, super_category_id: $super_category_id, category_id: $category_id, sub_category_id: $sub_category_id) {
      id
      kind
      title
      questions { qid type label help required multi options }
    }
  }
`;

export const SUBMIT_HOST_REQUEST = gql`
  mutation SubmitHostRequest($input: SubmitHostRequestInput!) {
    submitHostRequest(input: $input) {
      id
      request_no
      status
    }
  }
`;

/** Leaf category ids the caller already holds or has pending — disables those picker options. */
export const MY_HOST_TAKEN_CATEGORY_IDS = gql`
  query MyHostTakenCategoryIds {
    myHostTakenCategoryIds
  }
`;
