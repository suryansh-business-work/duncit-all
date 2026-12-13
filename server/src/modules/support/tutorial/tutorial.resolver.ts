import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import type { TableQueryInput } from '@utils/table-query';
import type { IdLike } from '@utils/request-cache';
import { loadPublicUser } from '@modules/access/user/user.loaders';
import { tutorialService } from './tutorial.service';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { tutorialEngagementService, type TutorialFeedArgs } from './tutorialEngagement.service';
import { tutorialInsightsService, type TutorialInsightsArgs } from './tutorialInsights.service';
import { tutorialReactionService } from './tutorialReaction.service';
import { tutorialSettingsService } from './tutorialSettings.service';
import { tutorialSettingsInputSchema } from './tutorialSettings.validator';
import type { TutorialStatus } from './tutorial.model';
import { tutorialInputSchema, tutorialTopicInputSchema } from './tutorial.validator';
import { TUTORIAL_ADMIN, TUTORIAL_RW } from './tutorial.access';

// Who may do what: tutorial.access (TUTORIAL_RW writes the videos, TUTORIAL_ADMIN runs Learnings).

const resolvers = {
  TutorialComment: {
    // Every comment of a page asks in the same tick: one batched user read.
    author: (parent: { author_id?: IdLike }, _a: unknown, ctx: GraphQLContext) =>
      parent.author_id ? loadPublicUser(ctx, String(parent.author_id)) : null,
  },
  Query: {
    tutorials: (_p: unknown, args: TutorialFeedArgs, ctx: GraphQLContext) =>
      tutorialEngagementService.feed(requireAuth(ctx).id, args),
    tutorialTopics: (_p: unknown, args: { include_inactive?: boolean | null }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      if (args.include_inactive) requireRole(ctx, TUTORIAL_RW);
      return tutorialService.topics(!!args.include_inactive);
    },
    // Anyone may read a published video's comments (duncit.com/apps); is_mine marks the signed-in member's own.
    tutorialComments: (
      _p: unknown,
      args: { tutorial_id: string; page?: number | null; page_size?: number | null },
      ctx: GraphQLContext
    ) => tutorialEngagementService.comments(ctx.user?.id ?? '', args.tutorial_id, args.page, args.page_size),
    tutorialsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_RW);
      return tutorialService.table(args.query);
    },
    tutorialTopicsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialService.topicsTable(args.query);
    },
    tutorialOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return tutorialSettingsService.get();
    },
    tutorialSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialSettingsService.get();
    },
    tutorialInsights: (_p: unknown, args: TutorialInsightsArgs, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialInsightsService.report(args);
    },
    tutorialStats: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialService.stats();
    },
  },
  Mutation: {
    createTutorial: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, TUTORIAL_RW);
      return tutorialService.create(await validate(tutorialInputSchema, args.input), actor.id);
    },
    updateTutorial: async (_p: unknown, args: { tutorial_id: string; input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, TUTORIAL_RW);
      return tutorialService.update(args.tutorial_id, await validate(tutorialInputSchema, args.input), actor.id);
    },
    setTutorialStatus: (
      _p: unknown,
      args: { tutorial_id: string; status: TutorialStatus },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, TUTORIAL_RW);
      return tutorialService.setStatus(args.tutorial_id, args.status);
    },
    updateTutorialSettings: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialSettingsService.update(await validate(tutorialSettingsInputSchema, args.input), actor.id);
    },
    deleteTutorial: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_RW);
      return tutorialService.remove(args.tutorial_id);
    },
    createTutorialTopic: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialService.createTopic(await validate(tutorialTopicInputSchema, args.input));
    },
    updateTutorialTopic: async (_p: unknown, args: { topic_id: string; input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialService.updateTopic(args.topic_id, await validate(tutorialTopicInputSchema, args.input));
    },
    deleteTutorialTopic: (_p: unknown, args: { topic_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialService.removeTopic(args.topic_id);
    },
    toggleTutorialLike: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialEngagementService.toggleLike(requireAuth(ctx).id, args.tutorial_id),
    addTutorialComment: (_p: unknown, args: { tutorial_id: string; text: string }, ctx: GraphQLContext) =>
      tutorialEngagementService.addComment(requireAuth(ctx).id, args.tutorial_id, args.text),
    deleteMyTutorialComment: (_p: unknown, args: { comment_id: string }, ctx: GraphQLContext) =>
      tutorialEngagementService.deleteMyComment(requireAuth(ctx).id, args.comment_id),
    markTutorialWatched: (
      _p: unknown,
      args: { tutorial_id: string; manual?: boolean | null },
      ctx: GraphQLContext
    ) => tutorialEngagementService.markWatched(requireAuth(ctx).id, args.tutorial_id, args.manual === true),
    toggleTutorialSave: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialReactionService.toggleSave(requireAuth(ctx).id, args.tutorial_id),
    rateTutorial: (_p: unknown, args: { tutorial_id: string; helpful?: boolean | null }, ctx: GraphQLContext) =>
      tutorialReactionService.rate(requireAuth(ctx).id, args.tutorial_id, args.helpful ?? null),
    recordTutorialPlay: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialReactionService.recordPlay(requireAuth(ctx).id, args.tutorial_id),
    recordTutorialShare: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialReactionService.recordShare(requireAuth(ctx).id, args.tutorial_id),
    downloadTutorial: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialReactionService.download(requireAuth(ctx).id, args.tutorial_id),
  },
};

/**
 * What a member does with a tutorial. With Support > Tutorials off these are
 * refused; reading the feed and every staff operation keep working, so the
 * Support desk can still manage the library while it is hidden.
 */
export const TUTORIAL_MEMBER_OPERATIONS = [
  'toggleTutorialLike',
  'addTutorialComment',
  'deleteMyTutorialComment',
  'markTutorialWatched',
  'toggleTutorialSave',
  'rateTutorial',
  'recordTutorialPlay',
  'recordTutorialShare',
  'downloadTutorial',
] as const;

export const tutorialResolvers = gateResolvers(resolvers, SUPPORT_FLAG.TUTORIALS, {
  fields: TUTORIAL_MEMBER_OPERATIONS,
});
