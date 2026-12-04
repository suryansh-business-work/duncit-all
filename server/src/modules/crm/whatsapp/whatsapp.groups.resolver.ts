import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { auditActorName } from '@utils/audit-actor';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { toCommunicationPub } from '@modules/clubs/clubWhatsapp/clubWa.service';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { waGroups, type GroupActor } from './whatsapp.groups';

type Input = { input: unknown };

/** CRM writers and Communications managers (both consoles run groups); an MCP call is recorded as MCP. */
export const WA_GROUP_ROLES = [...CRM_RW, 'COMMUNICATIONS_MANAGER'] as const;

async function actor(ctx: GraphQLContext): Promise<GroupActor> {
  const user = requireRole(ctx, WA_GROUP_ROLES);
  return { id: user.id, name: await auditActorName(user.id), source: isMcpContext(ctx) ? 'MCP' : 'MANUAL' };
}

export const waGroupsResolvers = {
  Query: {
    waGroupHistory: async (_p: unknown, args: Input & { limit?: number | null }, ctx: GraphQLContext) => {
      await actor(ctx);
      return waGroups.history(args.input, args.limit ?? 50);
    },
    waGroupInviteLink: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.inviteLink(args.input, await actor(ctx)),
  },
  Mutation: {
    waCreateGroup: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.create(args.input, await actor(ctx)),
    waAddGroupMembers: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.addMembers(args.input, await actor(ctx)),
    waRemoveGroupMembers: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.removeMembers(args.input, await actor(ctx)),
    waPromoteGroupAdmins: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.promoteAdmins(args.input, await actor(ctx)),
    waDemoteGroupAdmins: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.demoteAdmins(args.input, await actor(ctx)),
    waRenameGroup: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.rename(args.input, await actor(ctx)),
    waSetGroupDescription: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.describe(args.input, await actor(ctx)),
    waSetGroupPicture: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.setPicture(args.input, await actor(ctx)),
    waResetGroupInviteLink: async (_p: unknown, args: Input, ctx: GraphQLContext) => waGroups.resetInviteLink(args.input, await actor(ctx)),
    waPostToGroup: async (_p: unknown, args: Input, ctx: GraphQLContext) => {
      const row = await waGroups.post(args.input, await actor(ctx));
      return row ? toCommunicationPub(row) : null;
    },
  },
};
