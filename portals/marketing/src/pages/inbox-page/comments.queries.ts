import { gql } from '@apollo/client';
import type {
  SocialCommentAutomation as AutomationRecord,
  SocialCommentRemoval,
  SocialCommentSettings as SettingsRecord,
} from '@duncit/gql-types';

export type {
  SocialCommentAction,
  SocialCommentAutomationReason,
  SocialCommentAutomationState,
  SocialCommentCategory,
  SocialCommentRemoval,
  SocialCommentReplySource,
  SocialCommentSettingsInput,
} from '@duncit/gql-types';

/** What the automation did with a comment, or why it left it alone. */
export type SocialCommentAutomation = Omit<AutomationRecord, '__typename'>;

/** The parts every comment row and drawer read: what happened to it, by itself or by a person. */
export interface SocialCommentOutcome {
  removed_at: string | null;
  removed_how: SocialCommentRemoval | null;
  automation: SocialCommentAutomation | null;
}

/** The automation's settings with what it did by them, as the server holds them (bounds in comment-settings.types). */
export type SocialCommentSettings = Omit<SettingsRecord, '__typename'>;

const SETTINGS_FIELDS = gql`
  fragment SocialCommentSettingsFields on SocialCommentSettings {
    enabled
    enabled_at
    account_ids
    max_age_hours
    positive_action
    neutral_action
    negative_action
    flagged_action
    delete_categories
    delete_min_severity
    delete_requires_approval
    delete_daily_cap
    reply_requires_approval
    reply_source
    positive_templates
    neutral_templates
    negative_templates
    reply_delay_minutes
    reply_daily_cap
    reply_person_gap_hours
    hold_words
    stats {
      replied
      deleted
      waiting
      left
      failed
    }
  }
`;

export const SOCIAL_COMMENT_SETTINGS = gql`
  query SocialCommentSettings {
    socialCommentSettings {
      ...SocialCommentSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_SOCIAL_COMMENT_SETTINGS = gql`
  mutation UpdateSocialCommentSettings($input: SocialCommentSettingsInput!) {
    updateSocialCommentSettings(input: $input) {
      ...SocialCommentSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

/** Taking one down from a row: the queue reads itself again, so only what changed comes back. */
export const DELETE_SOCIAL_COMMENT = gql`
  mutation DeleteSocialComment($id: ID!) {
    deleteSocialComment(id: $id) {
      id
      status
      removed_at
      removed_how
      removed_by_name
    }
  }
`;

/** What became of the comment that was taken down. */
export interface RemovedComment {
  id: string;
  status: 'OPEN' | 'REPLIED' | 'DONE' | 'SPAM';
  removed_at: string | null;
  removed_how: SocialCommentRemoval | null;
  removed_by_name: string;
}
