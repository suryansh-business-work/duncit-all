import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { TUTORIAL_STAFF_RW } from './tutorial.access';
import { LEARNING_MANAGERS } from './learning.constants';
import { languageVersions, myProgress, type TutorialParent } from './learningFields';
import { learningProgressService } from './learningProgress.service';
import { myLearningDashboard } from './learningDashboard.service';
import { learningUserReport, type UserReportArgs } from './learningReport.service';
import { learningTeamOverview, type TeamArgs } from './learningTeam.service';
import { learningColleagues, type ColleaguesArgs } from './learningColleagues.service';
import { learningVideo, learningVideosTable, reorderLearningPlaylist, setLearningVideosStatus } from './learningManage.service';
import { tutorialStaffService } from './tutorialStaff.service';
import type { TutorialLanguage, TutorialStatus } from './tutorial.model';

/**
 * The Learning platform's operations. Who may do what, always decided here on
 * the server: a signed-in person reads and writes only their own progress,
 * the managers (Super Admin, Learning manager) read anyone's, any staff member
 * compares themselves with the colleagues of their portals, and the library is
 * managed by the seats that write tutorials.
 */

/** The signed-in person and the roles a staff-only video is judged by. */
const viewer = (ctx: GraphQLContext) => {
  const user = requireAuth(ctx);
  return { id: user.id, roles: user.roles };
};

const resolvers = {
  Tutorial: {
    language_versions: (parent: TutorialParent, _a: unknown, ctx: GraphQLContext) => languageVersions(ctx, parent),
    my_progress: (parent: TutorialParent, _a: unknown, ctx: GraphQLContext) => myProgress(ctx, parent),
  },
  Query: {
    staffLearningPlaylists: (_p: unknown, args: { portal: string; language?: TutorialLanguage | null }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return tutorialStaffService.playlists(me.id, me.roles, args.portal, args.language);
    },
    staffLearningLink: (_p: unknown, args: { tutorial_id: string; language?: TutorialLanguage | null }, ctx: GraphQLContext) =>
      tutorialStaffService.link(viewer(ctx).roles, args.tutorial_id, args.language),
    learningVideo: (_p: unknown, args: { tutorial_id: string }, ctx: GraphQLContext) =>
      learningVideo(requireRole(ctx, TUTORIAL_STAFF_RW), args.tutorial_id),
    myLearningDashboard: (_p: unknown, args: { days?: number | null; language?: TutorialLanguage | null }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return myLearningDashboard(me.id, me.roles, args.days, undefined, args.language);
    },
    learningUserReport: (_p: unknown, args: UserReportArgs, ctx: GraphQLContext) => {
      requireRole(ctx, LEARNING_MANAGERS);
      return learningUserReport(args);
    },
    learningTeamOverview: (_p: unknown, args: TeamArgs, ctx: GraphQLContext) => {
      requireRole(ctx, LEARNING_MANAGERS);
      return learningTeamOverview(args);
    },
    learningColleagues: (_p: unknown, args: ColleaguesArgs, ctx: GraphQLContext) => learningColleagues(viewer(ctx), args),
    learningVideosTable: (_p: unknown, args: { query?: TableQueryInput | null; portal?: string | null; status?: TutorialStatus | null }, ctx: GraphQLContext) =>
      learningVideosTable(requireRole(ctx, TUTORIAL_STAFF_RW), args),
  },
  Mutation: {
    reportLearningHeartbeat: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return learningProgressService.heartbeat(me.id, me.roles, args.input);
    },
    setLearningCompleted: (_p: unknown, args: { tutorial_id: string; completed: boolean }, ctx: GraphQLContext) => {
      const me = viewer(ctx);
      return learningProgressService.setCompleted(me.id, me.roles, args.tutorial_id, args.completed);
    },
    setLearningVideosStatus: (_p: unknown, args: { ids: string[]; status: TutorialStatus }, ctx: GraphQLContext) =>
      setLearningVideosStatus(requireRole(ctx, TUTORIAL_STAFF_RW), args.ids, args.status),
    reorderLearningPlaylist: (_p: unknown, args: { portal: string; playlist: string; ids: string[] }, ctx: GraphQLContext) =>
      reorderLearningPlaylist(requireRole(ctx, TUTORIAL_STAFF_RW), args.portal, args.playlist, args.ids),
  },
};

/** Tracking what a person watches is a member action: with Support > Tutorials off it is refused, like markTutorialWatched. */
export const learningResolvers = gateResolvers(resolvers, SUPPORT_FLAG.TUTORIALS, {
  fields: ['reportLearningHeartbeat', 'setLearningCompleted'],
});
