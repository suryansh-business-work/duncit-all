import { gql } from '@apollo/client';

/** Social Accounts › Guard: the limits every post keeps, and the emergency stop (social.publishGuard.model.ts). */
export interface SocialPublishGuard {
  stopped: boolean;
  stop_reason: string;
  stopped_by_name: string;
  stopped_at: string | null;
  daily_limit: number;
  min_interval_minutes: number;
  duplicate_window_days: number;
  caption_similarity: number;
  updated_by_name: string;
  updated_at: string | null;
}

export type SocialPublishGuardInput = Pick<SocialPublishGuard, 'daily_limit' | 'min_interval_minutes' | 'duplicate_window_days' | 'caption_similarity'>;

const GUARD_FIELDS = `
  stopped
  stop_reason
  stopped_by_name
  stopped_at
  daily_limit
  min_interval_minutes
  duplicate_window_days
  caption_similarity
  updated_by_name
  updated_at
`;

export const SOCIAL_PUBLISH_GUARD = gql`
  query SocialPublishGuard {
    socialPublishGuard {
      ${GUARD_FIELDS}
    }
  }
`;

export const SAVE_SOCIAL_PUBLISH_GUARD = gql`
  mutation SaveSocialPublishGuard($input: SocialPublishGuardInput!) {
    saveSocialPublishGuard(input: $input) {
      ${GUARD_FIELDS}
    }
  }
`;

export const SET_SOCIAL_PUBLISHING_STOPPED = gql`
  mutation SetSocialPublishingStopped($stopped: Boolean!, $reason: String) {
    setSocialPublishingStopped(stopped: $stopped, reason: $reason) {
      ${GUARD_FIELDS}
    }
  }
`;
