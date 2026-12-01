import { FOLLOWER_SETTINGS_LIMITS } from '@modules/crm/marketing/social/followers/follower.settings';
import { FOLLOWER_FILE_LIMITS, FOLLOWER_TABLE, MESSAGE_TABLE, READ_TABLE } from '@modules/crm/marketing/social/followers/follower.config';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/** Marketing › Direct Messages › Followers, with the settings form's own bounds. */
const L = FOLLOWER_SETTINGS_LIMITS;
const range = ({ min, max }: { min: number; max: number }, text: string): ArgDoc => ({ text, minimum: min, maximum: max });

const FOLLOWER_ID = 'A follower: an id from marketing_social_followers_table. Never make one up.';
const YES = 'It reaches a real person as the brand: show the user the words and who they go to, and wait for a yes.';
const PLACEHOLDERS = 'true sends words in brackets as written; only when the user says the brackets are meant.';

export const SOCIAL_FOLLOWER_DOCS: FieldDocs = {
  'QUERY:socialFollowerAccounts': {
    summary:
      'Marketing: every connected account with how many follow it (followers), how many of them are listed here (listed) and how many can be messaged now (reachable). The two counts differ because most networks do not hand out the list: block says why. Never call listed the number of followers.',
  },
  'QUERY:socialFollowersTable': {
    summary: 'Marketing: the followers known here, of every account or one network. reach says whether one can be messaged from here (NOW), only by hand in the app (BY_HAND) or not at all (NONE), and reason why.',
    args: {
      query: tableText(FOLLOWER_TABLE, 'username and name'),
      platform: 'One network. Leave out for every one.',
      reachable: 'true lists only those who can be messaged from here now.',
    },
  },
  'QUERY:socialFollowerMessagesTable': {
    summary: 'Marketing: the log of messages to followers: sent, waiting, refused, left out and sent by hand, with who sent each and why one did not go.',
    args: { query: tableText(MESSAGE_TABLE, 'username, name, text, by_name and error') },
  },
  'QUERY:socialFollowerReadsTable': {
    summary: 'Marketing: the log of the followers lists: each reading and file, with how many were new, came back and left.',
    args: { query: tableText(READ_TABLE, 'account_name, by_name, file_name and error') },
  },
  'QUERY:socialFollowerBulkPreview': {
    summary: 'Marketing: who a message to several followers would reach, and who it leaves out and why. Nothing is queued. Read it before marketing_queue_social_follower_messages.',
    args: { follower_ids: 'The followers chosen.', 'follower_ids[]': FOLLOWER_ID },
  },
  'QUERY:socialFollowerSettings': { summary: 'Marketing: how often followers are read, and how many messages go to them and when.' },
  'MUTATION:readSocialFollowers': {
    summary:
      "Marketing: read an account's followers from its network now; for SUPER_ADMIN and MARKETING_MANAGER. Only an account whose block is null. X charges for each follower it returns, so say so and wait for a yes. It goes on after the answer: read marketing_social_follower_accounts again for last_read.",
    args: { account_id: 'An account from marketing_social_follower_accounts whose block is null.' },
  },
  'MUTATION:importSocialFollowers': {
    summary:
      "Marketing: put the followers of a file the user gave on an account's list; for SUPER_ADMIN and MARKETING_MANAGER. Only lines of that file, never people you found or made up. Not for YouTube.",
    args: {
      'input.account_id': 'An account from marketing_social_follower_accounts.',
      'input.file_name': { text: 'What the file is called, for the log.', maxLength: FOLLOWER_FILE_LIMITS.fileName },
      'input.whole_list': 'true only when the user says the file is every follower: everybody not in it is then marked as having left.',
      'input.rows': `The file's lines, 1 to ${FOLLOWER_FILE_LIMITS.rows.toLocaleString('en-US')}.`,
      'input.rows[]': 'One follower.',
      'input.rows[].username': 'Their username on the network, with or without @.',
      'input.rows[].name': 'Their name, when the file has it.',
      'input.rows[].followed_at': 'When they followed, as an ISO date, when the file has it.',
    },
  },
  'MUTATION:sendSocialFollowerMessage': {
    summary: `Marketing: send one follower a message now. Only one whose reach is NOW; the server refuses the rest with the reason. ${YES}`,
    args: {
      'input.follower_id': FOLLOWER_ID,
      'input.text': 'The message; {name} is their first name. At most max_length of the follower.',
      'input.allow_placeholders': PLACEHOLDERS,
    },
  },
  'MUTATION:recordSocialFollowerMessage': {
    summary: 'Marketing: record a message the user says they sent by hand in the network’s own app. Nothing is sent. Only when the user says they sent it.',
    args: { 'input.follower_id': FOLLOWER_ID, 'input.text': 'What they sent.', 'input.allow_placeholders': PLACEHOLDERS },
  },
  'MUTATION:queueSocialFollowerMessages': {
    summary: `Marketing: queue one message for several followers, sent one by one; for SUPER_ADMIN and MARKETING_MANAGER. Only those whose bulk_reason is READY get it: people who wrote to the account, on Instagram and Facebook within 24 hours. Show the preview first. ${YES} Never raise a limit to get more out.`,
    args: {
      'input.follower_ids': 'The followers chosen, at most bulk_max of the settings.',
      'input.follower_ids[]': FOLLOWER_ID,
      'input.text': 'The message; {name} is each person’s first name.',
      'input.allow_placeholders': PLACEHOLDERS,
    },
  },
  'MUTATION:cancelSocialFollowerMessages': {
    summary: 'Marketing: stop a send to several followers; what went already stays sent.',
    args: { batch_id: 'The batch_id of its messages in marketing_social_follower_messages_table.' },
  },
  'MUTATION:setSocialFollowersDoNotMessage': {
    summary: 'Marketing: mark followers Do not message, or take the mark off. Take it off only when the user says so.',
    args: { ids: 'At most 200 followers.', 'ids[]': FOLLOWER_ID, value: 'true marks them; false takes the mark off.' },
  },
  'MUTATION:updateSocialFollowerSettings': {
    summary:
      'Marketing: change Followers › Settings; for SUPER_ADMIN and MARKETING_MANAGER. It replaces every setting, so read marketing_social_follower_settings first and send back what the user did not change.',
    args: {
      'input.auto_read': 'true reads the lists by themselves.',
      'input.read_every_hours': range(L.read_every_hours, 'Hours between two readings of an account.'),
      'input.check_chats': 'true asks Instagram whether the people who wrote to us follow.',
      'input.x_followers': 'true reads X’s list, which X charges for. The X account must be reconnected once.',
      'input.x_read_limit': range(L.x_read_limit, 'The most followers one reading asks X for.'),
      'input.bulk_enabled': 'true lets one message go to several followers.',
      'input.bulk_max': range(L.bulk_max, 'The most people one such send reaches.'),
      'input.bulk_gap_seconds': range(L.bulk_gap_seconds, 'Seconds between two of its messages from one account.'),
      'input.bulk_person_gap_days': range(L.bulk_person_gap_days, 'Days after a message in which the person is left out of one; 0 leaves nobody out.'),
      'input.bulk_schedule': 'ALWAYS, or BETWEEN the two times.',
      'input.bulk_from': "HH:mm in the admin's time zone.",
      'input.bulk_to': "HH:mm in the admin's time zone; not the same as bulk_from.",
      'input.account_daily_limit': range(L.account_daily_limit, 'The most messages one account sends from Followers in 24 hours.'),
    },
  },
};
