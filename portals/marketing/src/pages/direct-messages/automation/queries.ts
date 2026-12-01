import { gql } from '@apollo/client';
import type { SocialReplyBasis, SocialReplyLanguage } from '../reply-options-form';

export type SocialAiReplyTone = 'FRIENDLY' | 'PROFESSIONAL' | 'PLAYFUL' | 'CONCISE';
export type SocialAiReplySchedule = 'ALWAYS' | 'BETWEEN' | 'OUTSIDE';

/** How the AI answers chats by itself, and what is done to chats without anyone pressing a button. */
export interface SocialDmAutomation {
  ai_reply_enabled: boolean;
  ai_reply_all_chats: boolean;
  ai_reply_new_chats: boolean;
  ai_reply_approval: boolean;
  ai_reply_delay_seconds: number;
  ai_reply_schedule: SocialAiReplySchedule;
  /** HH:mm in the admin's time zone. */
  ai_reply_from: string;
  ai_reply_to: string;
  ai_reply_chat_cap: number;
  ai_reply_account_cap: number;
  ai_reply_tone: SocialAiReplyTone;
  ai_reply_basis: SocialReplyBasis;
  ai_reply_prompt: string;
  ai_reply_language: SocialReplyLanguage;
  ai_reply_knowledge: string;
  ai_reply_disclosure: string;
  ai_reply_handoff_keywords: string[];
  ai_reply_handoff_message: string;
  follow_up_enabled: boolean;
  follow_up_hours: number;
  auto_sentiment: boolean;
  auto_map_leads: boolean;
  auto_lead_from_hot: boolean;
  auto_close_days: number;
}

const AUTOMATION_FIELDS = gql`
  fragment SocialDmAutomationFields on SocialDmAutomation {
    ai_reply_enabled
    ai_reply_all_chats
    ai_reply_new_chats
    ai_reply_approval
    ai_reply_delay_seconds
    ai_reply_schedule
    ai_reply_from
    ai_reply_to
    ai_reply_chat_cap
    ai_reply_account_cap
    ai_reply_tone
    ai_reply_basis
    ai_reply_prompt
    ai_reply_language
    ai_reply_knowledge
    ai_reply_disclosure
    ai_reply_handoff_keywords
    ai_reply_handoff_message
    follow_up_enabled
    follow_up_hours
    auto_sentiment
    auto_map_leads
    auto_lead_from_hot
    auto_close_days
  }
`;

export const SOCIAL_DM_AUTOMATION = gql`
  query SocialDmAutomation {
    socialDmAutomation {
      ...SocialDmAutomationFields
    }
  }
  ${AUTOMATION_FIELDS}
`;

export const UPDATE_SOCIAL_DM_AUTOMATION = gql`
  mutation UpdateSocialDmAutomation($input: SocialDmAutomationInput!) {
    updateSocialDmAutomation(input: $input) {
      ...SocialDmAutomationFields
    }
  }
  ${AUTOMATION_FIELDS}
`;
