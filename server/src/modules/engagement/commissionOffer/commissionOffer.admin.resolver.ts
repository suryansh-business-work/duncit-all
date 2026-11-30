import type { GraphQLContext } from '@context';
import { LOYALTY_ADMIN_READ, LOYALTY_ADMIN_WRITE, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { offerGroups, searchHosts, searchVenues, type AddMembersInput } from './commissionOffer.audience';
import type { BeneficiaryKind, CommissionOfferStatus } from './commissionOffer.rules';
import { commissionOfferService } from './commissionOffer.service';
import { commissionOfferStats } from './commissionOffer.stats';
import type { CommissionOfferInput } from './commissionOffer.validator';

/* Run from the Loyalty console beside the other programmes, on its seats: who
   may read the programme, and who may give Duncit's commission away. */
export const commissionOfferAdminResolvers = {
  Query: {
    commissionOffersTable: async (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return commissionOfferService.table(args.query);
    },
    commissionOffer: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return commissionOfferService.byId(args.id);
    },
    commissionOfferMembersTable: async (
      _p: unknown,
      args: { offer_id: string; query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return commissionOfferService.membersTable(args.offer_id, args.query);
    },
    commissionOfferUsagesTable: async (
      _p: unknown,
      args: { offer_id?: string | null; query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return commissionOfferService.usagesTable(args.offer_id, args.query);
    },
    // People's names and contacts: only for those who may add them.
    commissionOfferCandidates: async (
      _p: unknown,
      args: { kind: BeneficiaryKind; term: string; offer_id?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return args.kind === 'HOST' ? searchHosts(args.term, args.offer_id) : searchVenues(args.term, args.offer_id);
    },
    commissionOfferGroups: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return offerGroups();
    },
    commissionOfferAddPreview: async (_p: unknown, args: { id: string; input: AddMembersInput }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.addPreview(args.id, args.input);
    },
    commissionOfferStats: async (
      _p: unknown,
      args: { offer_id?: string | null; months?: number | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, LOYALTY_ADMIN_READ);
      return commissionOfferStats.stats(args.offer_id, args.months);
    },
  },
  Mutation: {
    createCommissionOffer: async (_p: unknown, args: { input: CommissionOfferInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.create(args.input, actor.id);
    },
    updateCommissionOffer: async (_p: unknown, args: { id: string; input: CommissionOfferInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.update(args.id, args.input, actor.id);
    },
    setCommissionOfferStatus: async (
      _p: unknown,
      args: { id: string; status: CommissionOfferStatus },
      ctx: GraphQLContext
    ) => {
      const actor = requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.setStatus(args.id, args.status, actor.id);
    },
    deleteCommissionOffer: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.remove(args.id);
    },
    addCommissionOfferMembers: async (
      _p: unknown,
      args: { id: string; input: AddMembersInput },
      ctx: GraphQLContext
    ) => {
      const actor = requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.addMembers(args.id, args.input, actor.id);
    },
    removeCommissionOfferMember: async (_p: unknown, args: { member_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.removeMember(args.member_id);
    },
    resendCommissionOfferMessages: async (_p: unknown, args: { member_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOYALTY_ADMIN_WRITE);
      return commissionOfferService.resendMessages(args.member_id);
    },
  },
};
