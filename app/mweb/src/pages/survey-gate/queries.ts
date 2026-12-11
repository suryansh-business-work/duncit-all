import { gql } from '@apollo/client';
import type { SocialHandles } from '@duncit/onboarding';
import type { SurveyKind } from '@duncit/earn';
import type { BrandSocialLink } from '@duncit/utils';

// The category picker's and survey lookup's documents and types moved to
// @duncit/earn with the components that send them (the host-apply flow shares
// them with the Partners portal); re-exported so the gate keeps one import.
export { ACTIVE_SURVEY_FOR, CATEGORIES } from '@duncit/earn';
export type {
  ActiveSurvey,
  CategoryLevel,
  CategoryOption,
  SurveyKind,
  SurveyQuestion,
  SurveyQuestionType,
} from '@duncit/earn';

export interface OnboardingIntro {
  host_intro_html: string;
  venue_intro_html: string;
  ecomm_intro_html: string;
  club_admin_intro_html: string;
  /** Only the website is asked for: the network profiles come from `brandSocialLinks`. */
  social_handles: Pick<SocialHandles, 'website_url'>;
}

export interface OnboardingIntroResult {
  onboardingIntro: OnboardingIntro;
  /** Duncit's own profiles (Marketing › Social Accounts › Profile Links), read
   * with the intro so the survey stays one request. */
  brandSocialLinks?: Partial<BrandSocialLink>[] | null;
}

export const ONBOARDING_INTRO = gql`
  query SurveyGateOnboardingIntro {
    onboardingIntro {
      host_intro_html
      venue_intro_html
      ecomm_intro_html
      club_admin_intro_html
      social_handles {
        website_url
      }
    }
    brandSocialLinks {
      platform
      url
      tooltip
    }
  }
`;

export const MY_SURVEY_RESPONSE = gql`
  query MySurveyResponse($survey_id: ID!) {
    mySurveyResponse(survey_id: $survey_id) { survey_id submitted_at }
  }
`;

export const SUBMIT_SURVEY_RESPONSE = gql`
  mutation SubmitSurveyResponse($survey_id: ID!, $answers: [SurveyAnswerInput!]!) {
    submitSurveyResponse(survey_id: $survey_id, answers: $answers) { survey_id submitted_at }
  }
`;

export const MY_MEETING = gql`
  query MyMeeting($kind: SurveyKind!) {
    myMeeting(kind: $kind) {
      id
      request_no
      status
      requested_at
      scheduled_at
      meeting_link
      reschedule_count
    }
  }
`;

export const REQUEST_MEETING = gql`
  mutation RequestMeeting($kind: SurveyKind!, $input: RequestMeetingInput!) {
    requestMeeting(kind: $kind, input: $input) { id }
  }
`;

export const MEETING_SLOTS = gql`
  query MeetingSlots($kind: SurveyKind) {
    meetingSlots(kind: $kind) {
      start_at
      end_at
      available
    }
  }
`;

export interface MeetingSlot {
  start_at: string;
  end_at: string;
  available: boolean;
}

/** Internal route to continue to after the gate (PartnerRedirect handles the external jump). */
export const PARTNER_PATH: Record<SurveyKind, string> = {
  VENUE: '/register-venue',
  HOST: '/become-host',
  ECOMM: '/products/manage',
  CLUB_ADMIN: '/club-admin',
};
