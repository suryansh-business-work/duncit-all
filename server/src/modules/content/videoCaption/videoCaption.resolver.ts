import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import type { TutorialLanguage } from '@modules/support/tutorial/tutorial.model';
import { captionStaffRoles, isCaptionStaff } from './videoCaption.access';
import type { VideoCaptionOwner } from './videoCaption.model';
import { videoCaptionService } from './videoCaption.service';
import { captionCuesSchema } from './videoCaption.validator';

interface OwnerArgs {
  owner_kind: VideoCaptionOwner;
  owner_id: string;
}

export const videoCaptionResolvers = {
  Query: {
    // Public: duncit.com/apps and the Learnings players read finished tracks without a sign-in;
    // a staff-only Learning's only by the staff of its portal (the Learning console).
    videoCaptions: (_p: unknown, args: OwnerArgs, ctx: GraphQLContext) =>
      videoCaptionService.tracks(args.owner_kind, args.owner_id, isCaptionStaff(ctx.user, args.owner_kind), ctx.user?.roles ?? []),
  },
  Mutation: {
    saveVideoCaptions: async (_p: unknown, args: OwnerArgs & { language: TutorialLanguage; cues: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, captionStaffRoles(args.owner_kind));
      const cues = await validate(captionCuesSchema, args.cues);
      return videoCaptionService.save(args.owner_kind, args.owner_id, args.language, cues);
    },
    regenerateVideoCaptions: async (_p: unknown, args: OwnerArgs, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, captionStaffRoles(args.owner_kind));
      return videoCaptionService.regenerate(args.owner_kind, args.owner_id, actor.id);
    },
  },
};
