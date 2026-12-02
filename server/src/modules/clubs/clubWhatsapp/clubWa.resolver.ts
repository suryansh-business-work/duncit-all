import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { auditActorName } from '@utils/audit-actor';
import type { TableQueryInput } from '@utils/table-query';
import { assertClubWaAccess, clubWaSettings, isClubWriter } from './clubWa.settings';
import { clubWaService } from './clubWa.service';
import { clubWaOverview } from './clubWa.overview';
import { messageClubFollowers } from './clubWa.message';

/** Who reads every club's automation at once (read-only; changing a club stays with that club's admins and writers). */
export const CLUB_WA_OVERVIEW_ROLES = ['SUPER_ADMIN', 'AGENTS_MANAGER', 'COMMUNICATIONS_MANAGER'] as const;

type Parent = unknown;
interface ByClub {
  club_id: string;
}

/** Every field checks, on the server, that the caller may manage this club; the global stop is SUPER_ADMIN's. */
const access = (ctx: GraphQLContext, clubId: string) => {
  const actor = requireAuth(ctx);
  return assertClubWaAccess(actor, clubId).then((club) => ({ actor, club }));
};

export const clubWhatsappResolvers = {
  Query: {
    clubWhatsappSettings: async (_p: Parent, args: ByClub, ctx: GraphQLContext) => clubWaSettings.get((await access(ctx, args.club_id)).club),
    clubWhatsappGroupChoices: async (_p: Parent, args: ByClub, ctx: GraphQLContext) => {
      const { actor, club } = await access(ctx, args.club_id);
      return clubWaService.groupChoices(isClubWriter(actor) ? null : club);
    },
    clubWhatsappPreview: async (_p: Parent, args: ByClub & { pod_id?: string | null }, ctx: GraphQLContext) => clubWaService.preview((await access(ctx, args.club_id)).club, args.pod_id),
    clubWhatsappCommunications: async (_p: Parent, args: ByClub & { query?: TableQueryInput | null }, ctx: GraphQLContext) =>
      clubWaService.communications((await access(ctx, args.club_id)).club, args.query),
    clubWhatsappAutomationStatus: async (_p: Parent, args: ByClub, ctx: GraphQLContext) => clubWaService.automationStatus((await access(ctx, args.club_id)).club),
    clubWhatsappGlobalStop: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ['SUPER_ADMIN']);
      return clubWaService.globalStop();
    },
    clubWhatsappOverview: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CLUB_WA_OVERVIEW_ROLES);
      return clubWaOverview();
    },
  },
  Mutation: {
    saveClubWhatsappSettings: async (_p: Parent, args: ByClub & { input: unknown }, ctx: GraphQLContext) => {
      const { actor, club } = await access(ctx, args.club_id);
      return clubWaSettings.save(club, args.input, actor);
    },
    sendClubWhatsappTest: async (_p: Parent, args: ByClub & { destination_id?: string | null }, ctx: GraphQLContext) => {
      const { actor, club } = await access(ctx, args.club_id);
      return clubWaService.sendTest(club, args.destination_id, actor, await auditActorName(actor.id));
    },
    announcePodOnWhatsapp: async (_p: Parent, args: ByClub & { pod_id: string; destination_id?: string | null }, ctx: GraphQLContext) => {
      const { actor, club } = await access(ctx, args.club_id);
      return clubWaService.announcePod(club, args.pod_id, args.destination_id, actor, await auditActorName(actor.id));
    },
    messageClubWhatsappFollowers: async (_p: Parent, args: ByClub & { input: unknown }, ctx: GraphQLContext) => {
      const { actor, club } = await access(ctx, args.club_id);
      return messageClubFollowers(club, args.input, await auditActorName(actor.id));
    },
    retryClubWhatsappEvent: async (_p: Parent, args: ByClub & { event_id: string }, ctx: GraphQLContext) => clubWaService.retryEvent((await access(ctx, args.club_id)).club, args.event_id),
    setClubWhatsappGlobalStop: async (_p: Parent, args: { paused: boolean; reason?: string | null }, ctx: GraphQLContext) =>
      clubWaService.setGlobalStop(args.paused, args.reason ?? '', requireRole(ctx, ['SUPER_ADMIN'])),
  },
};
