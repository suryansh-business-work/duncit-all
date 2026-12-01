import { gql } from '@apollo/client';
import type { SocialPlatform } from '../queries';
import type { SocialCalendarItem, SocialPostCaption, SocialPostMedia, SocialPostType } from '../publish.queries';

export type SocialCalendarKind = SocialCalendarItem['kind'];

/** One entry of the calendar, by what it is and its id. */
export interface PostRef {
  kind: SocialCalendarKind;
  id: string;
}

export interface QualityParameterScore {
  name: string;
  /** 0 to 10. */
  score: number;
  reason: string;
  /** '' when there is nothing to change. */
  fix: string;
}

export interface PostQuality {
  /** 0 to 100. */
  score: number;
  summary: string;
  parameters: QualityParameterScore[];
  /** '' when the text needs no change. */
  improved_text: string;
  checked_at: string;
  stale: boolean;
}

export interface QualityCheckResult extends PostRef {
  quality: PostQuality | null;
  message: string | null;
}

export interface QualityReport {
  min_score: number;
  posts: number;
  checked: number;
  stale: number;
  below_min: number;
  average_score: number | null;
  parameters: { name: string; average_score: number; posts: number }[];
  platforms: { platform: SocialPlatform; posts: number; average_score: number }[];
  weakest: SocialCalendarItem[];
  best: SocialCalendarItem[];
  to_check: PostRef[];
}

export interface PostingTime {
  /** Monday 1 to Sunday 7. */
  weekday: number;
  /** 'HH:mm'. */
  time: string;
  /** Null: every network. */
  platform: SocialPlatform | null;
}

export interface HashtagGroup {
  name: string;
  hashtags: string[];
}

export interface WeeklyGoal {
  platform: SocialPlatform;
  posts: number;
}

export interface CalendarSettings {
  quality_parameters: string[];
  quality_parameter_library: string[];
  quality_min_score: number;
  quality_auto_check: boolean;
  labels: string[];
  hashtag_groups: HashtagGroup[];
  posting_times: PostingTime[];
  weekly_goals: WeeklyGoal[];
}

export type CalendarSettingsInput = Omit<CalendarSettings, 'quality_parameter_library'>;

export interface SuggestedTime {
  weekday: number;
  time: string;
  average_engagement: number;
  posts: number;
}

export interface GoalProgressRow {
  platform: SocialPlatform;
  goal: number;
  published: number;
  planned: number;
}

export interface BulkItemResult extends PostRef {
  ok: boolean;
  message: string | null;
}

export interface BulkResult {
  done: number;
  failed: number;
  results: BulkItemResult[];
}

/** A post as it stands in the composer. */
export interface QualityDraftInput {
  platforms: SocialPlatform[];
  text: string;
  captions: SocialPostCaption[];
  media: SocialPostMedia[];
  post_type: SocialPostType;
  first_comment: string;
}

const QUALITY_FIELDS = gql`
  fragment SocialPostQualityFields on SocialPostQuality {
    score
    summary
    parameters {
      name
      score
      reason
      fix
    }
    improved_text
    checked_at
    stale
  }
`;

const SETTINGS_FIELDS = gql`
  fragment SocialCalendarSettingsFields on SocialCalendarSettings {
    quality_parameters
    quality_parameter_library
    quality_min_score
    quality_auto_check
    labels
    hashtag_groups {
      name
      hashtags
    }
    posting_times {
      weekday
      time
      platform
    }
    weekly_goals {
      platform
      posts
    }
  }
`;

const REPORT_ITEM_FIELDS = gql`
  fragment SocialQualityReportItem on SocialCalendarItem {
    id
    kind
    at
    status
    text
    media_url
    media_count
    permalink
    platforms
    account_names
    engagement
    labels
    quality {
      score
      stale
      checked_at
    }
  }
`;

const BULK_FIELDS = gql`
  fragment SocialBulkResultFields on SocialBulkResult {
    done
    failed
    results {
      kind
      id
      ok
      message
    }
  }
`;

export const SOCIAL_CALENDAR_SETTINGS = gql`
  query SocialCalendarSettings {
    socialCalendarSettings {
      ...SocialCalendarSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const SAVE_SOCIAL_CALENDAR_SETTINGS = gql`
  mutation SaveSocialCalendarSettings($input: SocialCalendarSettingsInput!) {
    saveSocialCalendarSettings(input: $input) {
      ...SocialCalendarSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const SOCIAL_POST_QUALITY = gql`
  query SocialPostQuality($kind: SocialCalendarKind!, $id: ID!) {
    socialPostQuality(kind: $kind, id: $id) {
      ...SocialPostQualityFields
    }
  }
  ${QUALITY_FIELDS}
`;

export const CHECK_SOCIAL_POSTS_QUALITY = gql`
  mutation CheckSocialPostsQuality($posts: [SocialCalendarRefInput!]!) {
    checkSocialPostsQuality(posts: $posts) {
      kind
      id
      message
      quality {
        ...SocialPostQualityFields
      }
    }
  }
  ${QUALITY_FIELDS}
`;

export const CHECK_SOCIAL_DRAFT_QUALITY = gql`
  mutation CheckSocialDraftQuality($input: SocialQualityDraftInput!) {
    checkSocialDraftQuality(input: $input) {
      ...SocialPostQualityFields
    }
  }
  ${QUALITY_FIELDS}
`;

export const SOCIAL_QUALITY_REPORT = gql`
  query SocialQualityReport($from: String!, $to: String!, $platform: SocialPlatform) {
    socialQualityReport(from: $from, to: $to, platform: $platform) {
      min_score
      posts
      checked
      stale
      below_min
      average_score
      parameters {
        name
        average_score
        posts
      }
      platforms {
        platform
        posts
        average_score
      }
      weakest {
        ...SocialQualityReportItem
      }
      best {
        ...SocialQualityReportItem
      }
      to_check {
        kind
        id
      }
    }
  }
  ${REPORT_ITEM_FIELDS}
`;

export const SOCIAL_NEXT_FREE_TIMES = gql`
  query SocialNextFreeTimes($platforms: [SocialPlatform!], $count: Int) {
    socialNextFreeTimes(platforms: $platforms, count: $count)
  }
`;

export const SOCIAL_SUGGESTED_TIMES = gql`
  query SocialSuggestedTimes($platform: SocialPlatform) {
    socialSuggestedTimes(platform: $platform) {
      weekday
      time
      average_engagement
      posts
    }
  }
`;

export const SOCIAL_WEEKLY_GOALS = gql`
  query SocialWeeklyGoals {
    socialWeeklyGoals {
      platform
      goal
      published
      planned
    }
  }
`;

export const DELETE_SOCIAL_CALENDAR_POSTS = gql`
  mutation DeleteSocialCalendarPosts($posts: [SocialCalendarRefInput!]!, $from_networks: Boolean) {
    deleteSocialCalendarPosts(posts: $posts, from_networks: $from_networks) {
      ...SocialBulkResultFields
    }
  }
  ${BULK_FIELDS}
`;

export const RESCHEDULE_SOCIAL_POSTS = gql`
  mutation RescheduleSocialPosts($ids: [ID!]!, $scheduled_at: String, $shift_minutes: Int) {
    rescheduleSocialPosts(ids: $ids, scheduled_at: $scheduled_at, shift_minutes: $shift_minutes) {
      ...SocialBulkResultFields
    }
  }
  ${BULK_FIELDS}
`;

export const MOVE_SOCIAL_POSTS_TO_DRAFTS = gql`
  mutation MoveSocialPostsToDrafts($ids: [ID!]!) {
    moveSocialPostsToDrafts(ids: $ids) {
      ...SocialBulkResultFields
    }
  }
  ${BULK_FIELDS}
`;

export const LABEL_SOCIAL_POSTS = gql`
  mutation LabelSocialPosts($ids: [ID!]!, $add: [String!], $remove: [String!]) {
    labelSocialPosts(ids: $ids, add: $add, remove: $remove) {
      ...SocialBulkResultFields
    }
  }
  ${BULK_FIELDS}
`;
