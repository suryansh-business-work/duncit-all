import { gql } from '@apollo/client';

const ROW_FIELDS = `
  id
  kind
  question
  answer
  tags
  is_active
  sort_order
  created_at
`;

export const ONBOARDING_QUESTIONS_TABLE = gql`
  query OnboardingQuestionsTable($query: TableQueryInput) {
    onboardingQuestionsTable(query: $query) {
      total
      rows { ${ROW_FIELDS} }
    }
  }
`;

export const CREATE_ONBOARDING_QUESTION = gql`
  mutation CreateOnboardingQuestion($input: OnboardingQuestionInput!) {
    createOnboardingQuestion(input: $input) {
      id
    }
  }
`;

export const UPDATE_ONBOARDING_QUESTION = gql`
  mutation UpdateOnboardingQuestion($id: ID!, $input: OnboardingQuestionInput!) {
    updateOnboardingQuestion(id: $id, input: $input) {
      id
    }
  }
`;

export const DELETE_ONBOARDING_QUESTION = gql`
  mutation DeleteOnboardingQuestion($id: ID!) {
    deleteOnboardingQuestion(id: $id)
  }
`;
