import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  CANCEL_SOCIAL_FOLLOWER_MESSAGES,
  IMPORT_SOCIAL_FOLLOWERS,
  QUEUE_SOCIAL_FOLLOWER_MESSAGES,
  READ_SOCIAL_FOLLOWERS,
  RECORD_SOCIAL_FOLLOWER_MESSAGE,
  SEND_SOCIAL_FOLLOWER_MESSAGE,
  SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE,
  SOCIAL_FOLLOWERS_SETUP,
  SOCIAL_FOLLOWER_BULK_PREVIEW,
  UPDATE_SOCIAL_FOLLOWER_SETTINGS,
  type ImportSocialFollowersInput,
  type SocialFollower,
  type SocialFollowerAccount,
  type SocialFollowerBulkInput,
  type SocialFollowerBulkPreview,
  type SocialFollowerMessage,
  type SocialFollowerMessageInput,
  type SocialFollowerRead,
  type SocialFollowerSettings,
} from '../../src/pages/direct-messages/followers/queries';

/** An Instagram follower who wrote an hour ago: can be messaged from here. */
export const makeFollower = (over: Partial<SocialFollower> = {}): SocialFollower => ({
  id: 'f1',
  account_id: 'sa1',
  account_name: 'Duncit IG',
  platform: 'INSTAGRAM',
  username: 'asha.k',
  name: 'Asha K',
  avatar_url: 'https://cdn/asha.jpg',
  profile_url: 'https://www.instagram.com/asha.k/',
  followers_count: 1200,
  verified: false,
  state: 'FOLLOWING',
  sources: ['CHAT'],
  followed_at: null,
  first_seen_at: '2026-11-25T08:00:00.000Z',
  do_not_message: false,
  last_messaged_at: null,
  messages_sent: 0,
  reach: 'NOW',
  reason: 'READY',
  conversation_id: 'dm1',
  window_state: 'OPEN',
  window_closes_at: '2026-11-26T08:00:00.000Z',
  max_length: 1000,
  ...over,
});

export const makeFollowerAccount = (over: Partial<SocialFollowerAccount> = {}): SocialFollowerAccount => ({
  id: 'sa1',
  name: 'Duncit IG',
  handle: 'duncit',
  avatar_url: 'https://cdn/ig.jpg',
  platform: 'INSTAGRAM',
  followers: 1930,
  listed: 412,
  reachable: 7,
  left_30_days: 3,
  list_source: 'CHAT',
  can_message: true,
  block: null,
  missing_permission: null,
  reading: false,
  last_read: { id: 'r1', status: 'DONE', error: '', started_at: '2026-11-25T08:00:00.000Z', finished_at: '2026-11-25T08:01:00.000Z' },
  ...over,
});

export const makeFollowerSettings = (over: Partial<SocialFollowerSettings> = {}): SocialFollowerSettings => ({
  auto_read: true,
  read_every_hours: 24,
  check_chats: true,
  x_followers: false,
  x_read_limit: 1000,
  bulk_enabled: true,
  bulk_max: 25,
  bulk_gap_seconds: 30,
  bulk_person_gap_days: 7,
  bulk_schedule: 'BETWEEN',
  bulk_from: '10:00',
  bulk_to: '20:00',
  account_daily_limit: 50,
  ...over,
});

export const makeFollowerMessage = (over: Partial<SocialFollowerMessage> = {}): SocialFollowerMessage => ({
  id: 'm1',
  batch_id: null,
  follower_id: 'f1',
  account_id: 'sa1',
  account_name: 'Duncit IG',
  platform: 'INSTAGRAM',
  username: 'asha.k',
  name: 'Asha K',
  text: 'See you Sunday',
  way: 'DIRECT',
  status: 'SENT',
  reason: null,
  error: '',
  conversation_id: 'dm1',
  by_name: 'Dee Em',
  created_at: '2026-11-25T08:00:00.000Z',
  due_at: '2026-11-25T08:00:00.000Z',
  finished_at: '2026-11-25T08:00:02.000Z',
  ...over,
});

export const makeFollowerRead = (over: Partial<SocialFollowerRead> = {}): SocialFollowerRead => ({
  id: 'r1',
  account_id: 'sa1',
  account_name: 'Duncit IG',
  platform: 'INSTAGRAM',
  source: 'CHAT',
  status: 'DONE',
  found: 4,
  added: 2,
  returned: 1,
  left: 1,
  skipped: 0,
  error: '',
  file_name: '',
  by_name: 'Dee Em',
  started_at: '2026-11-25T08:00:00.000Z',
  finished_at: '2026-11-25T08:01:00.000Z',
  ...over,
});

const storedAccount = (account: SocialFollowerAccount) => ({
  __typename: 'SocialFollowerAccount',
  ...account,
  last_read: account.last_read && { __typename: 'SocialFollowerRead', ...account.last_read },
});
const storedSettings = (settings: SocialFollowerSettings) => ({ __typename: 'SocialFollowerSettings', ...settings });
const failed = (message: string) => ({ errors: [new GraphQLError(message)] });

export const followersSetupMock = (
  accounts: SocialFollowerAccount[] = [makeFollowerAccount()],
  settings: SocialFollowerSettings = makeFollowerSettings()
): MockedResponse => ({
  request: { query: SOCIAL_FOLLOWERS_SETUP },
  result: { data: { socialFollowerAccounts: accounts.map(storedAccount), socialFollowerSettings: storedSettings(settings) } },
});

export const followersSetupErrorMock = (message: string): MockedResponse => ({ request: { query: SOCIAL_FOLLOWERS_SETUP }, result: failed(message) });

export const readFollowersMock = (accountId: string, accounts: SocialFollowerAccount[]): MockedResponse => ({
  request: { query: READ_SOCIAL_FOLLOWERS, variables: { account_id: accountId } },
  result: { data: { readSocialFollowers: accounts.map(storedAccount) } },
});

export const readFollowersErrorMock = (accountId: string, message: string): MockedResponse => ({
  request: { query: READ_SOCIAL_FOLLOWERS, variables: { account_id: accountId } },
  result: failed(message),
});

/** Null is a server that did not say what it made of the file. */
export const importFollowersMock = (input: ImportSocialFollowersInput, read: { found: number; added: number } | null): MockedResponse => ({
  request: { query: IMPORT_SOCIAL_FOLLOWERS, variables: { input } },
  result: { data: read ? { importSocialFollowers: { __typename: 'SocialFollowerRead', id: 'r9', left: 0, skipped: 0, ...read } } : null },
});

export const importFollowersErrorMock = (input: ImportSocialFollowersInput, message: string): MockedResponse => ({
  request: { query: IMPORT_SOCIAL_FOLLOWERS, variables: { input } },
  result: failed(message),
});

const sent = (follower: SocialFollower) => ({
  __typename: 'SocialFollowerSend',
  message: { __typename: 'SocialFollowerMessage', id: 'm9', status: 'SENT' },
  follower: { __typename: 'SocialFollower', ...follower },
});

export const sendFollowerMessageMock = (input: SocialFollowerMessageInput, follower: SocialFollower | null = makeFollower()): MockedResponse => ({
  request: { query: SEND_SOCIAL_FOLLOWER_MESSAGE, variables: { input } },
  result: { data: follower ? { sendSocialFollowerMessage: sent(follower) } : null },
});

export const sendFollowerMessageErrorMock = (input: SocialFollowerMessageInput, message: string): MockedResponse => ({
  request: { query: SEND_SOCIAL_FOLLOWER_MESSAGE, variables: { input } },
  result: failed(message),
});

export const recordFollowerMessageMock = (input: SocialFollowerMessageInput): MockedResponse => ({
  request: { query: RECORD_SOCIAL_FOLLOWER_MESSAGE, variables: { input } },
  result: { data: { recordSocialFollowerMessage: sent(makeFollower({ reach: 'BY_HAND' })) } },
});

export const bulkPreviewMock = (ids: string[], preview: SocialFollowerBulkPreview): MockedResponse => ({
  request: { query: SOCIAL_FOLLOWER_BULK_PREVIEW, variables: { follower_ids: ids } },
  result: {
    data: {
      socialFollowerBulkPreview: {
        __typename: 'SocialFollowerBulkPreview',
        ...preview,
        left_out: preview.left_out.map((one) => ({ __typename: 'SocialFollowerLeftOut', ...one })),
      },
    },
  },
});

export const bulkPreviewErrorMock = (ids: string[], message: string): MockedResponse => ({
  request: { query: SOCIAL_FOLLOWER_BULK_PREVIEW, variables: { follower_ids: ids } },
  result: failed(message),
});

export const queueFollowerMessagesMock = (input: SocialFollowerBulkInput, sendable: number | null): MockedResponse => ({
  request: { query: QUEUE_SOCIAL_FOLLOWER_MESSAGES, variables: { input } },
  result: { data: sendable === null ? null : { queueSocialFollowerMessages: { __typename: 'SocialFollowerBulk', batch_id: 'b1', sendable } } },
});

export const queueFollowerMessagesErrorMock = (input: SocialFollowerBulkInput, message: string): MockedResponse => ({
  request: { query: QUEUE_SOCIAL_FOLLOWER_MESSAGES, variables: { input } },
  result: failed(message),
});

export const cancelFollowerMessagesMock = (batchId: string, stopped: number | null): MockedResponse => ({
  request: { query: CANCEL_SOCIAL_FOLLOWER_MESSAGES, variables: { batch_id: batchId } },
  result: { data: stopped === null ? null : { cancelSocialFollowerMessages: stopped } },
});

export const cancelFollowerMessagesErrorMock = (batchId: string, message: string): MockedResponse => ({
  request: { query: CANCEL_SOCIAL_FOLLOWER_MESSAGES, variables: { batch_id: batchId } },
  result: failed(message),
});

export const markFollowersMock = (ids: string[], value: boolean): MockedResponse => ({
  request: { query: SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE, variables: { ids, value } },
  result: { data: { setSocialFollowersDoNotMessage: ids.length } },
});

export const markFollowersErrorMock = (ids: string[], value: boolean, message: string): MockedResponse => ({
  request: { query: SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE, variables: { ids, value } },
  result: failed(message),
});

/** Answers only the exact input: one field more, `__typename` say, and it is not answered. */
export const updateFollowerSettingsMock = (input: SocialFollowerSettings): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_FOLLOWER_SETTINGS, variables: { input } },
  result: { data: { updateSocialFollowerSettings: storedSettings(input) } },
});

export const updateFollowerSettingsErrorMock = (input: SocialFollowerSettings, message: string): MockedResponse => ({
  request: { query: UPDATE_SOCIAL_FOLLOWER_SETTINGS, variables: { input } },
  result: failed(message),
});
