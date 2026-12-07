import { slackService } from './slack.service';
import { slackAdminService, type CreateSlackChannelInput } from './slack.admin.service';
import type { GraphQLContext } from '@context';
import { requireAuth, requireRole, TESTS_MANAGER } from '@middleware/rbac';

// Reading and posting to Slack is the Communications console's; server-side
// code calls slackService.send directly (ungated) for its own notifications.
const SLACK_MANAGE = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'];
// The Tech console still picks a results channel on App Builds, and the Tests
// console on E2E settings, so the two reads behind that picker stay open to both.
const SLACK_READ = [...SLACK_MANAGE, 'TECH_MANAGER', TESTS_MANAGER];

export const slackResolvers = {
  Query: {
    slackConfigured: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_READ);
      return slackService.configured();
    },
    slackChannels: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_READ);
      return slackService.channels();
    },
    slackChannelHistory: (
      _p: unknown,
      args: { channel: string; limit?: number | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackService.history(args.channel, args.limit);
    },
    slackPermissions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackService.permissions();
    },
    slackChannelInfo: (_p: unknown, args: { channel: string }, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackAdminService.info(args.channel);
    },
    slackChannelMembers: (_p: unknown, args: { channel: string }, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackAdminService.members(args.channel);
    },
    slackUsers: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackAdminService.users();
    },
    slackMessagePermalink: (_p: unknown, args: { channel: string; ts: string }, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackAdminService.permalink(args.channel, args.ts);
    },
  },
  Mutation: {
    createSlackChannel: (_p: unknown, args: { input: CreateSlackChannelInput }, ctx: GraphQLContext) =>
      slackAdminService.create(args.input, requireRole(ctx, SLACK_MANAGE).id),
    renameSlackChannel: (_p: unknown, args: { channel: string; name: string }, ctx: GraphQLContext) =>
      slackAdminService.rename(args.channel, args.name, requireRole(ctx, SLACK_MANAGE).id),
    setSlackChannelTopic: (_p: unknown, args: { channel: string; topic: string }, ctx: GraphQLContext) =>
      slackAdminService.setTopic(args.channel, args.topic, requireRole(ctx, SLACK_MANAGE).id),
    setSlackChannelPurpose: (_p: unknown, args: { channel: string; purpose: string }, ctx: GraphQLContext) =>
      slackAdminService.setPurpose(args.channel, args.purpose, requireRole(ctx, SLACK_MANAGE).id),
    archiveSlackChannel: (_p: unknown, args: { channel: string }, ctx: GraphQLContext) =>
      slackAdminService.archive(args.channel, requireRole(ctx, SLACK_MANAGE).id),
    inviteToSlackChannel: (
      _p: unknown,
      args: { channel: string; input: { user_ids?: string[] | null; emails?: string[] | null } },
      ctx: GraphQLContext
    ) => slackAdminService.invite(args.channel, args.input, requireRole(ctx, SLACK_MANAGE).id),
    removeFromSlackChannel: (_p: unknown, args: { channel: string; user: string }, ctx: GraphQLContext) =>
      slackAdminService.remove(args.channel, args.user, requireRole(ctx, SLACK_MANAGE).id),
    updateSlackMessage: (_p: unknown, args: { channel: string; ts: string; text: string }, ctx: GraphQLContext) =>
      slackAdminService.updateMessage(args.channel, args.ts, args.text, requireRole(ctx, SLACK_MANAGE).id),
    deleteSlackMessage: (_p: unknown, args: { channel: string; ts: string }, ctx: GraphQLContext) =>
      slackAdminService.deleteMessage(args.channel, args.ts, requireRole(ctx, SLACK_MANAGE).id),
    sendSlackMessage: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackService.send(args.input);
    },
    joinSlackChannel: (_p: unknown, args: { channel: string }, ctx: GraphQLContext) => {
      requireRole(ctx, SLACK_MANAGE);
      return slackService.join(args.channel);
    },
    // Any signed-in user may report a problem / send feedback; identity is taken
    // from the token, not the client, so this needs no Slack-manage role.
    submitAppFeedback: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      // Saves the report, then announces it best-effort. The return shape is
      // unchanged so the app and mWeb keep working; `ok` now means "filed",
      // which is the thing the reporter actually cares about.
      return feedbackSubmit(user, args.input);
    },
  },
};

/** Kept out of the resolver map so the slack module does not import the support
 * module at load time — they are otherwise independent. */
async function feedbackSubmit(user: { id: string; email?: string | null }, input: any) {
  const { feedbackService } = await import('@modules/support/feedback/feedback.service');
  const report = await feedbackService.submit(user, input);
  return { ok: true, channel: report.report_no, ts: report.slack_ts ?? '' };
}
