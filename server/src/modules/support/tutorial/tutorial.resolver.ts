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
import { tutorialCommentResolvers } from './tutorialComment.resolver';
import type { TutorialCommentsArgs } from './tutorialComment.service';
import { tutorialInsightsService, type TutorialInsightsArgs } from './tutorialInsights.service';
import { tutorialReactionService } from './tutorialReaction.service';
import { tutorialSettingsService } from './tutorialSettings.service';
import { tutorialSettingsInputSchema } from './tutorialSettings.validator';
import type { TutorialAudience, TutorialStatus } from './tutorial.model';
import { tutorialInputSchema, tutorialTopicInputSchema } from './tutorial.validator';
import { TUTORIAL_ADMIN, TUTORIAL_RW, TUTORIAL_SETTINGS_READERS, requireTutorialWriter } from './tutorial.access';
import { tutorialStaffService, type StaffLearningsArgs } from './tutorialStaff.service';
import { uploadMetaFromContext } from '@modules/platform/uploadedFile/uploadedFile.origin';

// Who may do what: tutorial.access (TUTORIAL_RW writes the videos, TUTORIAL_ADMIN runs Learnings,
// LEARNING_MANAGER writes staff-only ones) and tutorial.audience (who watches a staff-only one).

/** The signed-in person and the roles a staff-only video is judged by. */
const viewer = (ctx: GraphQLContext) => {
  const user = requireAuth(ctx);
  return { id: user.id, roles: user.roles };
};

/** The audience an input names, read before validation so the gate runs first. */
const audienceOf = (input: unknown): TutorialAudience | null => {
  const { audience } = input as { audience?: unknown };
  return audience === 'STAFF' || audience === 'PUBLIC' ? audience : null;
};

/** The other recording an input pairs with, read before validation so its gate runs first. */
const partnerOf = (input: unknown): string => {
  const { pair_with } = input as { pair_with?: unknown };
  return typeof pair_with === 'string' ? pair_with.trim() : '';
};

/** The writer of the saved video and, when the input pairs it, of the other recording too: pairing changes both. */
async function requireInputWriter(ctx: GraphQLContext, input: unknown, tutorial_id?: string) {
  const actor = await requireTutorialWriter(ctx, { tutorial_id, audience: audienceOf(input) });
  const partner = partnerOf(input);
  if (partner) await requireTutorialWriter(ctx, { tutorial_id: partner });
  return actor;
}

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
    // parent_id asks for the replies of one comment, sort for the order (newest first when left out).
    tutorialComments: (_p: unknown, args: TutorialCommentsArgs & { tutorial_id: string }, ctx: GraphQLContext) =>
      tutorialEngagementService.comments(ctx.user?.id ?? '', args.tutorial_id, args.page, args.page_size, ctx.user?.roles ?? [], {
        parent_id: args.parent_id,
        sort: args.sort,
      }),
    // The Learning console: staff-only videos of the portals the person works in.
    staffLearnings: (_p: unknown, args: StaffLearningsArgs, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialStaffService.list(me.id, me.roles, args);
    },
    staffLearningPortals: (_p: unknown, _a: unknown, ctx: GraphQLContext) => tutorialStaffService.portals(viewer(ctx).roles),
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
    // Read by the Learning console's upload dialog too (allowed formats, size limit); only Support changes them.
    tutorialSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_SETTINGS_READERS);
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
      const actor = await requireInputWriter(ctx, args.input);
      return tutorialService.create(await validate(tutorialInputSchema, args.input), actor.id);
    },
    updateTutorial: async (_p: unknown, args: { tutorial_id: string; input: unknown }, ctx: GraphQLContext) => {
      const actor = await requireInputWriter(ctx, args.input, args.tutorial_id);
      return tutorialService.update(args.tutorial_id, await validate(tutorialInputSchema, args.input), actor.id);
    },
    setTutorialStatus: async (
      _p: unknown,
      args: { tutorial_id: string; status: TutorialStatus },
      ctx: GraphQLContext
    ) => {
      await requireTutorialWriter(ctx, { tutorial_id: args.tutorial_id });
      return tutorialService.setStatus(args.tutorial_id, args.status);
    },
    updateTutorialSettings: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, TUTORIAL_ADMIN);
      return tutorialSettingsService.update(await validate(tutorialSettingsInputSchema, args.input), actor.id);
    },
    deleteTutorial: async (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const actor = await requireTutorialWriter(ctx, { tutorial_id: args.tutorial_id });
      const { origin, surface } = uploadMetaFromContext(ctx);
      return tutorialService.remove(args.tutorial_id, { actorId: actor.id, origin, surface });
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
    toggleTutorialLike: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialEngagementService.toggleLike(me.id, args.tutorial_id, me.roles);
    },
    addTutorialComment: (_p: unknown, args: { tutorial_id: string; text: string; parent_id?: string | null }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialEngagementService.addComment(me.id, args.tutorial_id, args.text, me.roles, args.parent_id);
    },
    ...tutorialCommentResolvers.Mutation,
    deleteMyTutorialComment: (_p: unknown, args: { comment_id: string }, ctx: GraphQLContext) =>
      tutorialEngagementService.deleteMyComment(requireAuth(ctx).id, args.comment_id),
    markTutorialWatched: (
      _p: unknown,
      args: { tutorial_id: string; manual?: boolean | null },
      ctx: GraphQLContext
    ) => {
      const me = viewer(ctx);
      return tutorialEngagementService.markWatched(me.id, args.tutorial_id, args.manual === true, me.roles);
    },
    toggleTutorialSave: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialReactionService.toggleSave(me.id, args.tutorial_id, me.roles);
    },
    rateTutorial: (_p: unknown, args: { tutorial_id: string; helpful?: boolean | null }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialReactionService.rate(me.id, args.tutorial_id, args.helpful ?? null, me.roles);
    },
    recordTutorialPlay: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialReactionService.recordPlay(me.id, args.tutorial_id, me.roles);
    },
    recordTutorialShare: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialReactionService.recordShare(me.id, args.tutorial_id, me.roles);
    },
    downloadTutorial: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialReactionService.download(me.id, args.tutorial_id, me.roles);
    },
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
  'editTutorialComment',
  'toggleTutorialCommentLike',
  'recordTutorialCommentShare',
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
