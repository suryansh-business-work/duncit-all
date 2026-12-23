import { gql } from '@apollo/client';
import { SHARE_LINK_MUTATION } from '@duncit/utils';
import type {
  Tutorial,
  TutorialInsights,
  TutorialSettings,
  TutorialStats,
  TutorialTopic,
} from '@duncit/gql-types';

const TUTORIAL_ROW_FIELDS = gql`
  fragment SupportTutorialRow on Tutorial {
    id
    title
    description
    topic
    language
    video_url
    audio_versions {
      language
      video_url
      duration_sec
    }
    thumbnail_url
    duration_sec
    status
    sort_order
    view_count
    like_count
    comment_count
    share_count
    save_count
    download_count
    helpful_count
    not_helpful_count
    apps
    created_at
  }
`;

export const TUTORIALS_TABLE = gql`
  query SupportTutorialsTable($query: TableQueryInput) {
    tutorialsTable(query: $query) {
      total
      rows {
        ...SupportTutorialRow
      }
    }
  }
  ${TUTORIAL_ROW_FIELDS}
`;

const TOPIC_ROW_FIELDS = gql`
  fragment SupportTutorialTopicRow on TutorialTopic {
    id
    key
    label
    sort_order
    is_active
    created_at
  }
`;

export const TUTORIAL_TOPICS = gql`
  query SupportTutorialTopics {
    tutorialTopics(include_inactive: true) {
      ...SupportTutorialTopicRow
    }
  }
  ${TOPIC_ROW_FIELDS}
`;

export const TUTORIAL_TOPICS_TABLE = gql`
  query SupportTutorialTopicsTable($query: TableQueryInput) {
    tutorialTopicsTable(query: $query) {
      total
      rows {
        ...SupportTutorialTopicRow
      }
    }
  }
  ${TOPIC_ROW_FIELDS}
`;

export const TUTORIAL_STATS = gql`
  query SupportTutorialStats {
    tutorialStats {
      total_views
      unique_viewers
      published_tutorials
      total_likes
      total_comments
      top_tutorials {
        tutorial_id
        title
        view_count
        like_count
        comment_count
      }
    }
  }
`;

/** Every tutorial's id and title, for the insights picker. */
export const TUTORIAL_OPTIONS = gql`
  query SupportTutorialOptions($query: TableQueryInput) {
    tutorialsTable(query: $query) {
      rows {
        id
        title
      }
    }
  }
`;

export const SET_TUTORIAL_STATUS = gql`
  mutation SupportSetTutorialStatus($tutorial_id: ID!, $status: TutorialStatus!) {
    setTutorialStatus(tutorial_id: $tutorial_id, status: $status) {
      id
      status
    }
  }
`;

/** The tracked link for a published learning — the one members share. */
export const TUTORIAL_SHARE_LINK = gql(SHARE_LINK_MUTATION);

const SETTINGS_FIELDS = gql`
  fragment SupportTutorialSettings on TutorialSettings {
    video_storage
    max_video_mb
    effective_max_video_mb
    allowed_video_formats
    min_duration_sec
    max_duration_sec
    require_vertical
    require_thumbnail
    require_description
    allow_comments
    allow_share
    allow_download
    allow_save
    allow_rating
    allow_report
    show_insights
    updated_at
  }
`;

export const TUTORIAL_SETTINGS = gql`
  query SupportTutorialSettings {
    tutorialSettings {
      ...SupportTutorialSettings
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_TUTORIAL_SETTINGS = gql`
  mutation SupportUpdateTutorialSettings($input: TutorialSettingsInput!) {
    updateTutorialSettings(input: $input) {
      ...SupportTutorialSettings
    }
  }
  ${SETTINGS_FIELDS}
`;

export const TUTORIAL_INSIGHTS = gql`
  query SupportTutorialInsights($from: String!, $to: String!, $tutorial_id: ID) {
    tutorialInsights(from: $from, to: $to, tutorial_id: $tutorial_id) {
      from
      to
      plays
      views
      completed_views
      unique_viewers
      likes
      comments
      saves
      shares
      downloads
      helpful
      not_helpful
      link_clicks
      completion_rate
      helpful_rate
      daily {
        date
        plays
        views
        likes
        comments
        saves
        shares
        downloads
        helpful
        not_helpful
      }
      top_tutorials {
        tutorial_id
        title
        thumbnail_url
        status
        plays
        views
        likes
        comments
        saves
        shares
        downloads
        helpful
        not_helpful
      }
      by_topic {
        key
        label
        views
        plays
      }
      by_language {
        key
        label
        views
        plays
      }
    }
  }
`;

export const CREATE_TUTORIAL = gql`
  mutation SupportCreateTutorial($input: TutorialInput!) {
    createTutorial(input: $input) {
      id
    }
  }
`;

export const UPDATE_TUTORIAL = gql`
  mutation SupportUpdateTutorial($tutorial_id: ID!, $input: TutorialInput!) {
    updateTutorial(tutorial_id: $tutorial_id, input: $input) {
      id
    }
  }
`;

export const DELETE_TUTORIAL = gql`
  mutation SupportDeleteTutorial($tutorial_id: ID!) {
    deleteTutorial(tutorial_id: $tutorial_id)
  }
`;

export const CREATE_TUTORIAL_TOPIC = gql`
  mutation SupportCreateTutorialTopic($input: TutorialTopicInput!) {
    createTutorialTopic(input: $input) {
      id
    }
  }
`;

export const UPDATE_TUTORIAL_TOPIC = gql`
  mutation SupportUpdateTutorialTopic($topic_id: ID!, $input: TutorialTopicInput!) {
    updateTutorialTopic(topic_id: $topic_id, input: $input) {
      id
    }
  }
`;

export const DELETE_TUTORIAL_TOPIC = gql`
  mutation SupportDeleteTutorialTopic($topic_id: ID!) {
    deleteTutorialTopic(topic_id: $topic_id)
  }
`;

/** The fields the tutorials table selects. */
export type TutorialRow = Omit<
  Tutorial,
  'updated_at' | 'liked_by_me' | 'watched_by_me' | 'saved_by_me' | 'helpful_by_me' | 'play_count'
>;

/** The fields the topic list and table select. */
export type TutorialTopicRow = Omit<TutorialTopic, 'updated_at'>;

export interface TutorialTopicsData {
  tutorialTopics: TutorialTopicRow[];
}

export interface TutorialSettingsData {
  tutorialSettings: TutorialSettings;
}

export interface UpdateTutorialSettingsData {
  updateTutorialSettings: TutorialSettings;
}

export interface TutorialInsightsData {
  tutorialInsights: Omit<TutorialInsights, 'total_tutorials' | 'published_tutorials'>;
}

export interface TutorialOptionsData {
  tutorialsTable: { rows: Pick<Tutorial, 'id' | 'title'>[] };
}

export interface TutorialStatsData {
  tutorialStats: Omit<TutorialStats, 'total_tutorials'>;
}
