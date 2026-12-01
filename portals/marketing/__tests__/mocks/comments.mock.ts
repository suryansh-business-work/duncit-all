import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  DELETE_SOCIAL_COMMENT,
  SOCIAL_COMMENT_SETTINGS,
  UPDATE_SOCIAL_COMMENT_SETTINGS,
  type RemovedComment,
  type SocialCommentAutomation,
  type SocialCommentSettings,
  type SocialCommentSettingsInput,
} from '../../src/pages/inbox-page/comments.queries';

export const makeAutomation = (over: Partial<SocialCommentAutomation> = {}): SocialCommentAutomation => ({
  action: 'REPLY',
  state: 'DONE',
  reason: 'POSITIVE',
  text: 'So glad you loved it!',
  error: '',
  due_at: null,
  at: '2026-11-30T10:00:00.000Z',
  run_id: null,
  ...over,
});

export const makeCommentSettings = (over: Partial<SocialCommentSettings> = {}): SocialCommentSettings => ({
  enabled: false,
  enabled_at: null,
  account_ids: [],
  max_age_hours: 24,
  positive_action: 'REPLY',
  neutral_action: 'NONE',
  negative_action: 'NONE',
  flagged_action: 'DELETE',
  delete_categories: ['ABUSE', 'SPAM'],
  delete_min_severity: 'MEDIUM',
  delete_requires_approval: true,
  delete_daily_cap: 25,
  reply_requires_approval: true,
  reply_source: 'AI',
  positive_templates: [],
  neutral_templates: [],
  negative_templates: [],
  reply_delay_minutes: 2,
  reply_daily_cap: 50,
  reply_person_gap_hours: 24,
  hold_words: ['REFUND', 'PAYMENT'],
  stats: { replied: 12, deleted: 3, waiting: 2, left: 40, failed: 1 },
  ...over,
});

/** The saved settings as a save sends them: without what only the server writes. */
export const commentSettingsInputOf = (settings: SocialCommentSettings): SocialCommentSettingsInput => {
  const input: Partial<SocialCommentSettings> = { ...settings };
  delete input.enabled_at;
  delete input.stats;
  return input as SocialCommentSettingsInput;
};

const gqlSettings = (settings: SocialCommentSettings) => ({
  __typename: 'SocialCommentSettings',
  ...settings,
  stats: { __typename: 'SocialCommentAutomationStats', ...settings.stats },
});

const rejection = (message: string) => ({ result: { errors: [new GraphQLError(message)] } });

export const commentSettingsMock = (settings: SocialCommentSettings = makeCommentSettings()): MockedResponse => ({
  request: { query: SOCIAL_COMMENT_SETTINGS },
  result: { data: { socialCommentSettings: gqlSettings(settings) } },
});

export const commentSettingsErrorMock = (message: string): MockedResponse => ({ request: { query: SOCIAL_COMMENT_SETTINGS }, ...rejection(message) });

export const updateCommentSettingsMock = (input: SocialCommentSettingsInput, settings: SocialCommentSettings): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_COMMENT_SETTINGS, variables: { input } },
  result: { data: { updateSocialCommentSettings: gqlSettings(settings) } },
});

export const updateCommentSettingsErrorMock = (input: SocialCommentSettingsInput, message: string): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_COMMENT_SETTINGS, variables: { input } },
  ...rejection(message),
});

export const makeRemoved = (over: Partial<RemovedComment> = {}): RemovedComment => ({
  id: 'c1',
  status: 'DONE',
  removed_at: '2026-12-01T09:00:00.000Z',
  removed_how: 'DELETE',
  removed_by_name: 'Ravi Boss',
  ...over,
});

export const deleteSocialCommentMock = (removed: RemovedComment = makeRemoved()): MockedResponse => ({
  request: { query: DELETE_SOCIAL_COMMENT, variables: { id: removed.id } },
  result: { data: { deleteSocialComment: { __typename: 'SocialComment', ...removed } } },
});

export const deleteSocialCommentErrorMock = (id: string, message: string): MockedResponse => ({
  request: { query: DELETE_SOCIAL_COMMENT, variables: { id } },
  ...rejection(message),
});
