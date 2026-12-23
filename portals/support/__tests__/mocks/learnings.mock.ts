import type { MockedResponse } from '@apollo/client/testing';
import { TUTORIAL_STUDIO_APPS } from '@duncit/tutorial-form';
import type { TutorialInsights, TutorialSettings } from '@duncit/gql-types';
import {
  CREATE_TUTORIAL,
  SET_TUTORIAL_STATUS,
  TUTORIALS_TABLE,
  TUTORIAL_INSIGHTS,
  TUTORIAL_OPTIONS,
  TUTORIAL_SETTINGS,
  TUTORIAL_SHARE_LINK,
  TUTORIAL_STATS,
  TUTORIAL_TOPICS,
  UPDATE_TUTORIAL_SETTINGS,
  type TutorialRow,
} from '../../src/pages/tutorials/queries';

export const makeSettings = (over: Partial<TutorialSettings> = {}): TutorialSettings => ({
  __typename: 'TutorialSettings',
  video_storage: 'AUTO',
  max_video_mb: 100,
  effective_max_video_mb: 100,
  allowed_video_formats: ['mp4', 'webm'],
  min_duration_sec: 10,
  max_duration_sec: 180,
  require_vertical: false,
  require_thumbnail: false,
  require_description: false,
  allow_comments: true,
  allow_share: true,
  allow_download: false,
  allow_save: true,
  allow_rating: true,
  allow_report: true,
  show_insights: true,
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const makeLearning = (over: Partial<TutorialRow> = {}): TutorialRow => ({
  __typename: 'Tutorial',
  id: 't1',
  title: 'Join a pod',
  description: 'Two taps',
  topic: 'joining',
  language: 'en',
  video_url: 'https://ik.imagekit.io/duncit/a.mp4',
  audio_versions: [],
  thumbnail_url: '',
  duration_sec: 60,
  status: 'PUBLISHED',
  sort_order: 0,
  view_count: 12,
  like_count: 4,
  comment_count: 3,
  share_count: 2,
  save_count: 5,
  download_count: 1,
  helpful_count: 6,
  not_helpful_count: 1,
  apps: [],
  created_at: '2026-11-30T10:00:00.000Z',
  ...over,
});

const many = { maxUsageCount: 20 };

export const settingsMock = (settings = makeSettings()): MockedResponse => ({
  request: { query: TUTORIAL_SETTINGS },
  result: { data: { tutorialSettings: settings } },
  ...many,
});

export const settingsErrorMock = (): MockedResponse => ({
  request: { query: TUTORIAL_SETTINGS },
  error: new Error('down'),
  ...many,
});

export const updateSettingsMock = (expected: Record<string, unknown>, answer: TutorialSettings): MockedResponse => ({
  request: { query: UPDATE_TUTORIAL_SETTINGS, variables: (variables) => {
    const input = (variables as { input: Record<string, unknown> }).input;
    return Object.entries(expected).every(([key, value]) => JSON.stringify(input[key]) === JSON.stringify(value));
  } },
  result: { data: { updateTutorialSettings: answer } },
});

export const updateSettingsRefusalMock = (message: string, errors?: string[]): MockedResponse => ({
  request: { query: UPDATE_TUTORIAL_SETTINGS, variables: () => true },
  result: { errors: [{ message, extensions: { code: 'BAD_USER_INPUT', ...(errors ? { errors } : {}) } }] as never },
});

export const tableMock = (rows: TutorialRow[]): MockedResponse => ({
  request: { query: TUTORIALS_TABLE, variables: () => true },
  result: { data: { tutorialsTable: { __typename: 'TutorialTablePage', total: rows.length, rows } } },
  ...many,
});

export const statsMock = (): MockedResponse => ({
  request: { query: TUTORIAL_STATS },
  result: {
    data: {
      tutorialStats: {
        __typename: 'TutorialStats',
        total_views: 12,
        unique_viewers: 9,
        published_tutorials: 1,
        total_likes: 4,
        total_comments: 3,
        top_tutorials: [],
      },
    },
  },
  ...many,
});

export const topicsMock = (keys: string[] = ['joining']): MockedResponse => ({
  request: { query: TUTORIAL_TOPICS },
  result: {
    data: {
      tutorialTopics: keys.map((key, index) => ({
        __typename: 'TutorialTopic',
        id: `topic-${key}`,
        key,
        label: key === 'joining' ? 'Joining pods' : key,
        sort_order: index,
        is_active: true,
        created_at: '2026-11-30T10:00:00.000Z',
      })),
    },
  },
  ...many,
});

export const setStatusMock = (status: 'DRAFT' | 'PUBLISHED'): MockedResponse => ({
  request: { query: SET_TUTORIAL_STATUS, variables: { tutorial_id: 't1', status } },
  result: { data: { setTutorialStatus: { __typename: 'Tutorial', id: 't1', status } } },
});

export const setStatusErrorMock = (): MockedResponse => ({
  request: { query: SET_TUTORIAL_STATUS, variables: () => true },
  error: new Error('down'),
});

export const shareLinkMock = (url: string): MockedResponse => ({
  request: { query: TUTORIAL_SHARE_LINK, variables: { target: 'TUTORIAL', ref: 't1' } },
  result: { data: { shareLink: { __typename: 'ShareLink', url } } },
});

export const createRefusalMock = (message: string): MockedResponse => ({
  request: { query: CREATE_TUTORIAL, variables: () => true },
  result: { errors: [{ message, extensions: { code: 'BAD_USER_INPUT' } }] as never },
});

export const optionsMock = (): MockedResponse => ({
  request: { query: TUTORIAL_OPTIONS, variables: () => true },
  result: {
    data: {
      tutorialsTable: {
        __typename: 'TutorialTablePage',
        rows: [{ __typename: 'Tutorial', id: 't1', title: 'Join a pod' }],
      },
    },
  },
  ...many,
});

const DAY = { plays: 0, views: 0, likes: 0, comments: 0, saves: 0, shares: 0, downloads: 0, helpful: 0, not_helpful: 0 };

export const makeInsights = (over: Partial<TutorialInsights> = {}) => ({
  __typename: 'TutorialInsights' as const,
  from: '2026-11-25',
  to: '2026-12-01',
  plays: 40,
  views: 30,
  completed_views: 24,
  unique_viewers: 18,
  likes: 9,
  comments: 7,
  saves: 6,
  shares: 5,
  downloads: 4,
  helpful: 8,
  not_helpful: 2,
  link_clicks: 11,
  completion_rate: 60,
  helpful_rate: 80,
  daily: [
    { __typename: 'TutorialInsightDay' as const, ...DAY, date: '2026-11-30', views: 10, shares: 2 },
    { __typename: 'TutorialInsightDay' as const, ...DAY, date: '2026-12-01', views: 20, shares: 3 },
  ],
  top_tutorials: [
    {
      __typename: 'TutorialInsightRow' as const,
      ...DAY,
      tutorial_id: 't1',
      title: 'Join a pod',
      thumbnail_url: '',
      status: 'PUBLISHED' as const,
      views: 30,
    },
  ],
  by_topic: [{ __typename: 'TutorialInsightGroup' as const, key: 'joining', label: 'Joining pods', views: 30, plays: 40 }],
  by_language: [{ __typename: 'TutorialInsightGroup' as const, key: 'hi', label: 'hi', views: 12, plays: 20 }],
  ...over,
});

/** Answers every window, and remembers what it was asked. */
export const insightsMock = (asked: Record<string, unknown>[] = [], report = makeInsights()): MockedResponse => ({
  request: {
    query: TUTORIAL_INSIGHTS,
    variables: (variables) => {
      asked.push(variables as Record<string, unknown>);
      return true;
    },
  },
  result: { data: { tutorialInsights: report } },
  ...many,
});

export const insightsErrorMock = (): MockedResponse => ({
  request: { query: TUTORIAL_INSIGHTS, variables: () => true },
  error: new Error('down'),
  ...many,
});

/** The studio apps' names, for the Learning editor's app pages select. */
export const studioAppsMock = (): MockedResponse => ({
  request: { query: TUTORIAL_STUDIO_APPS },
  result: { data: { studioApps: [{ __typename: 'StudioApp', app: 'VENUE', studio: 'venue', name: 'Duncit Venue' }] } },
  ...many,
});
