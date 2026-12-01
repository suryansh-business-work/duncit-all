import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import type { TableQueryInput } from '@utils/table-query';
import { DM_ROLES, SETTINGS_MANAGE_ROLES } from '../social.conversation.resolver';
import { cancelBulk, previewBulk, queueBulk, type BulkInput } from './follower.bulk';
import { importFollowers } from './follower.import';
import { startRead } from './follower.read';
import { messageFollower, recordByHand, setDoNotMessage, type DoNotMessageInput, type FollowerMessageInput } from './follower.send';
import { loadFollowerSettings, saveFollowerSettings } from './follower.settings';
import {
  followerAccounts,
  followerById,
  followerMessage,
  followerMessagesTable,
  followerRead,
  followerReadsTable,
  followersTable,
  type FollowersTableArgs,
} from './follower.table';

/**
 * Marketing → Direct Messages → Followers. Everyone who works the DMs reads the
 * list and its logs, writes to one follower, marks one, and stops a send.
 * Reading a list (X charges for it), adding a file, sending to several and
 * changing Settings are for those who run the team. Every check is here, on the
 * server.
 */
type Ctx = GraphQLContext;

/** A logged message with the follower as they stand after it. */
async function sent(messageId: string) {
  const message = await followerMessage(messageId);
  return { message, follower: message ? await followerById(message.follower_id) : null };
}

export const socialFollowerResolvers = {
  Query: {
    socialFollowerAccounts: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return followerAccounts();
    },
    socialFollowersTable: (_p: unknown, args: FollowersTableArgs, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return followersTable(args);
    },
    socialFollowerMessagesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return followerMessagesTable(args.query);
    },
    socialFollowerReadsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return followerReadsTable(args.query);
    },
    socialFollowerBulkPreview: (_p: unknown, args: { follower_ids: string[] }, ctx: Ctx) => {
      requireRole(ctx, SETTINGS_MANAGE_ROLES);
      return previewBulk(args.follower_ids);
    },
    socialFollowerSettings: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return loadFollowerSettings();
    },
  },
  Mutation: {
    readSocialFollowers: async (_p: unknown, args: { account_id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
      const { done } = await startRead(args.account_id, user);
      // Its row of the log is closed whichever way it ends; nothing here waits for it.
      done.catch((error: unknown) => logs.server.error('social-followers', 'read', { error, account_id: args.account_id }));
      return followerAccounts();
    },
    importSocialFollowers: async (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
      return followerRead(await importFollowers(args.input, user));
    },
    sendSocialFollowerMessage: async (_p: unknown, args: { input: FollowerMessageInput }, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      return sent(await messageFollower(args.input, user));
    },
    recordSocialFollowerMessage: async (_p: unknown, args: { input: FollowerMessageInput }, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      return sent(await recordByHand(args.input, user));
    },
    queueSocialFollowerMessages: (_p: unknown, args: { input: BulkInput }, ctx: Ctx) => {
      const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
      return queueBulk(args.input, user);
    },
    cancelSocialFollowerMessages: (_p: unknown, args: { batch_id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      return cancelBulk(args.batch_id, user);
    },
    setSocialFollowersDoNotMessage: (_p: unknown, args: DoNotMessageInput, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      return setDoNotMessage(args, user);
    },
    updateSocialFollowerSettings: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
      return saveFollowerSettings(args.input, user.id);
    },
  },
};
