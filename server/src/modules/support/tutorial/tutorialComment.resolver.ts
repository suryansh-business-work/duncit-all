import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { TUTORIAL_STAFF_RW, requireTutorialWriter } from './tutorial.access';
import { tutorialCommentService } from './tutorialComment.service';

/** The signed-in person and the roles a staff-only video is judged by. */
const viewer = (ctx: GraphQLContext) => {
  const user = requireAuth(ctx);
  return { id: user.id, roles: user.roles };
};

/**
 * What a member does with a comment, and what a moderator does to one. The
 * list and the add / delete of a comment keep their older resolvers in
 * tutorial.resolver; these are the operations replies and likes added.
 */
export const tutorialCommentResolvers = {
  Mutation: {
    editTutorialComment: (_p: unknown, args: { comment_id: string; text: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialCommentService.edit(me.id, args.comment_id, args.text, me.roles);
    },
    toggleTutorialCommentLike: (_p: unknown, args: { comment_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialCommentService.toggleLike(me.id, args.comment_id, me.roles);
    },
    recordTutorialCommentShare: (_p: unknown, args: { comment_id: string }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialCommentService.recordShare(me.id, args.comment_id, me.roles);
    },
    /**
     * Moderators only: the platform admins, Support and the Website seat take down
     * any comment; the Learning console's own seat only those under staff-only videos.
     * The role gate runs before the comment is looked up, so a stranger learns nothing about an id.
     */
    removeTutorialComment: async (_p: unknown, args: { comment_id: string; reason?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, TUTORIAL_STAFF_RW);
      const tutorial_id = await tutorialCommentService.tutorialIdOf(args.comment_id);
      const actor = await requireTutorialWriter(ctx, { tutorial_id });
      return tutorialCommentService.moderate(actor.id, args.comment_id, args.reason);
    },
  },
};
