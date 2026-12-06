import { gql } from '@apollo/client';
import type { OnboardingKind } from '../../utils/onboardingKinds';

export type SurveyKind = OnboardingKind;

/** One question and what the applicant put — the row every answers block lists. */
export interface SurveyAnswerItem {
  label: string;
  answer: string;
}

export interface UserSurveyResponse {
  kind: SurveyKind;
  title: string;
  items: SurveyAnswerItem[];
}

/** What an applicant answered in the Earn with Duncit gate, per kind. Read by
 * the meeting drawer, the meeting decision dialog and the host review dialog. */
export const USER_SURVEY_RESPONSES = gql`
  query MeetingUserSurveyResponses($user_id: ID!) {
    userSurveyResponses(user_id: $user_id) {
      kind
      title
      items {
        label
        answer
      }
    }
  }
`;
