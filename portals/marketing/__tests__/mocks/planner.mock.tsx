import { createRef, type ReactNode } from 'react';
import { vi } from 'vitest';
import { GraphQLError, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { PlannerContext, type Planner, type PlannerPost } from '../../src/pages/social-accounts-page/planner/planner';
import {
  CHECK_SOCIAL_POSTS_QUALITY,
  SOCIAL_CALENDAR_SETTINGS,
  SOCIAL_QUALITY_REPORT,
  SOCIAL_WEEKLY_GOALS,
  type BulkItemResult,
  type BulkResult,
  type CalendarSettings,
  type CalendarSettingsInput,
  type GoalProgressRow,
  type PostQuality,
  type PostRef,
  type QualityCheckResult,
  type QualityReport,
} from '../../src/pages/social-accounts-page/planner/queries';
import { gqlSocialCalendarItem } from './social.mock';

export const makePlannerPost = (over: Partial<PlannerPost> = {}): PlannerPost => ({
  kind: 'PLANNED',
  id: 'c1',
  status: 'SCHEDULED',
  text: 'Run club recap',
  at: '2026-09-17T10:00:00.000Z',
  labels: [],
  quality: null,
  ...over,
});

export const makeQualityMark = (over: Partial<NonNullable<PlannerPost['quality']>> = {}) => ({ score: 82, stale: false, checked_at: '2026-09-14T08:00:00.000Z', ...over });

export const makePostQuality = (over: Partial<PostQuality> = {}): PostQuality => ({
  score: 60,
  summary: 'Good words, weak ending.',
  parameters: [
    { name: 'A strong hook', score: 9, reason: 'It opens with a question.', fix: '' },
    { name: 'A clear call to action', score: 3, reason: 'Nobody is asked to come.', fix: 'End with the sign-up link.' },
  ],
  improved_text: 'Who runs on Sunday? Sign up today.',
  checked_at: '2026-09-14T08:00:00.000Z',
  stale: false,
  ...over,
});

export const gqlPostQuality = (quality: PostQuality) => ({
  __typename: 'SocialPostQuality',
  ...quality,
  parameters: quality.parameters.map((parameter) => ({ __typename: 'SocialQualityParameterScore', ...parameter })),
});

export const makeCalendarSettings = (over: Partial<CalendarSettings> = {}): CalendarSettings => ({
  quality_parameters: ['A strong hook', 'A clear call to action'],
  quality_parameter_library: ['A strong hook', 'Warm and local', 'Easy to read'],
  quality_min_score: 70,
  quality_auto_check: false,
  labels: ['Event', 'Tips'],
  hashtag_groups: [{ name: 'Pune', hashtags: ['PuneLife', 'RunClub'] }],
  posting_times: [{ weekday: 1, time: '09:30', platform: null }],
  weekly_goals: [{ platform: 'INSTAGRAM', posts: 5 }],
  ...over,
});

/** What a save sends: everything but the ready-made parameters. */
export const settingsInputOf = (settings: CalendarSettings): CalendarSettingsInput => ({
  quality_parameters: settings.quality_parameters,
  quality_min_score: settings.quality_min_score,
  quality_auto_check: settings.quality_auto_check,
  labels: settings.labels,
  hashtag_groups: settings.hashtag_groups,
  posting_times: settings.posting_times,
  weekly_goals: settings.weekly_goals,
});

export const gqlCalendarSettings = (settings: CalendarSettings) => ({
  __typename: 'SocialCalendarSettings',
  ...settings,
  hashtag_groups: settings.hashtag_groups.map((group) => ({ __typename: 'SocialHashtagGroup', ...group })),
  posting_times: settings.posting_times.map((time) => ({ __typename: 'SocialPostingTime', ...time })),
  weekly_goals: settings.weekly_goals.map((goal) => ({ __typename: 'SocialWeeklyGoal', ...goal })),
});

export const calendarSettingsMock = (settings = makeCalendarSettings()): MockedResponse => ({
  request: { query: SOCIAL_CALENDAR_SETTINGS },
  result: { data: { socialCalendarSettings: gqlCalendarSettings(settings) } },
});

export const weeklyGoalsMock = (rows: GoalProgressRow[] = []): MockedResponse => ({
  request: { query: SOCIAL_WEEKLY_GOALS },
  result: { data: { socialWeeklyGoals: rows.map((row) => ({ __typename: 'SocialGoalProgress', ...row })) } },
});

/** What became of posts: the ones in `refused` were left as they were, with the reason. */
export function bulkResult(refs: readonly PostRef[], refused: Record<string, string> = {}): BulkResult {
  const results = refs.map(({ kind, id }): BulkItemResult => ({ kind, id, ok: !refused[id], message: refused[id] ?? null }));
  const failed = results.filter((item) => !item.ok).length;
  return { done: results.length - failed, failed, results };
}

const gqlBulkResult = (result: BulkResult) => ({
  __typename: 'SocialBulkResult',
  ...result,
  results: result.results.map((item) => ({ __typename: 'SocialBulkItemResult', ...item })),
});

/** A bulk change answered for exactly these variables; `calls` counts how often it was asked. */
export function bulkMock(query: DocumentNode, field: string, variables: Record<string, unknown>, result: BulkResult) {
  const calls = vi.fn(() => ({ data: { [field]: gqlBulkResult(result) } }));
  return { calls, mock: { request: { query, variables }, result: calls } as MockedResponse };
}

export const refusedMock = (query: DocumentNode, variables: Record<string, unknown>, message: string): MockedResponse => ({
  request: { query, variables },
  result: { errors: [new GraphQLError(message)] },
});

/** The answer to one batch of checks. */
export function qualityCheckMock(results: QualityCheckResult[]) {
  const calls = vi.fn(() => ({
    data: {
      checkSocialPostsQuality: results.map((result) => ({
        __typename: 'SocialQualityCheckResult',
        ...result,
        quality: result.quality && gqlPostQuality(result.quality),
      })),
    },
  }));
  const posts = results.map(({ kind, id }) => ({ kind, id }));
  return { calls, mock: { request: { query: CHECK_SOCIAL_POSTS_QUALITY, variables: { posts } }, result: calls } as MockedResponse };
}

export const makeQualityReport = (over: Partial<QualityReport> = {}): QualityReport => ({
  min_score: 70,
  posts: 12,
  checked: 10,
  stale: 2,
  below_min: 3,
  average_score: 74,
  parameters: [
    { name: 'A clear call to action', average_score: 5.4, posts: 10 },
    { name: 'A strong hook', average_score: 8, posts: 1 },
  ],
  platforms: [{ platform: 'INSTAGRAM', posts: 6, average_score: 71 }],
  weakest: [],
  best: [],
  to_check: [],
  ...over,
});

export const qualityReportMock = (variables: Record<string, unknown>, report = makeQualityReport()): MockedResponse => ({
  request: { query: SOCIAL_QUALITY_REPORT, variables },
  result: {
    data: {
      socialQualityReport: {
        __typename: 'SocialQualityReport',
        ...report,
        parameters: report.parameters.map((row) => ({ __typename: 'SocialQualityParameterAverage', ...row })),
        platforms: report.platforms.map((row) => ({ __typename: 'SocialQualityPlatformAverage', ...row })),
        weakest: report.weakest.map(gqlSocialCalendarItem),
        best: report.best.map(gqlSocialCalendarItem),
        to_check: report.to_check.map((ref) => ({ __typename: 'SocialCalendarRef', ...ref })),
      },
    },
  },
});

/** A planner whose every action is a spy. */
export const makePlanner = (over: Partial<Planner> = {}) => ({
  minScore: 70,
  picked: null,
  drag: createRef<null>() as unknown as Planner['drag'],
  toggle: vi.fn(),
  edit: vi.fn(() => Promise.resolve()),
  duplicate: vi.fn(() => Promise.resolve()),
  remove: vi.fn(),
  reschedule: vi.fn(),
  label: vi.fn(),
  toDrafts: vi.fn(() => Promise.resolve()),
  moveToDay: vi.fn(() => Promise.resolve()),
  showQuality: vi.fn(),
  checkQuality: vi.fn(() => Promise.resolve()),
  ...over,
});

/** The children where a planner is offered, as on the calendar. */
export const inPlanner = (planner: Planner, children: ReactNode) => <PlannerContext.Provider value={planner}>{children}</PlannerContext.Provider>;
