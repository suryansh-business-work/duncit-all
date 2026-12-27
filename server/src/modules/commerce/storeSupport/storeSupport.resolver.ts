import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { requireStoreAdmin } from '@modules/commerce/store/store.shared';
import type { TableQueryInput } from '@utils/table-query';
import type { StoreTicketStatus } from './storeTicket.model';
import { storeTicketService, type StoreTicketInput } from './storeTicket.service';

const claimOf = (ctx: GraphQLContext, accessKey?: string | null) => ({ userId: ctx.user?.id ?? null, accessKey });

/** The pet store's support desk. Staff fields need the store's own role, never Duncit's support roles. */
export const storeSupportResolvers = {
  Query: {
    storeMySupportTickets: (_p: unknown, _a: unknown, ctx: GraphQLContext) => storeTicketService.mine(requireAuth(ctx).id),
    storeOrderSupportTickets: (_p: unknown, a: { order_no: string; access_key?: string | null }, ctx: GraphQLContext) =>
      storeTicketService.forBuyerOrder(a.order_no, claimOf(ctx, a.access_key)),
    storeSupportTicketsTable: (_p: unknown, a: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeTicketService.table(a.query);
    },
    storeSupportTicket: (_p: unknown, a: { id: string }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeTicketService.get(a.id);
    },
    storeSupportTicketsForOrder: (_p: unknown, a: { order_id: string }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeTicketService.forOrder(a.order_id);
    },
  },
  Mutation: {
    storeCreateSupportTicket: (_p: unknown, a: { input: StoreTicketInput }, ctx: GraphQLContext) =>
      storeTicketService.create(ctx.user?.id ?? null, a.input),
    storeReplySupportTicket: (_p: unknown, a: { id: string; message: string; access_key?: string | null }, ctx: GraphQLContext) =>
      storeTicketService.replyAsShopper(claimOf(ctx, a.access_key), a.id, a.message),
    storeAnswerSupportTicket: (_p: unknown, a: { id: string; message: string }, ctx: GraphQLContext) =>
      storeTicketService.replyAsStaff(requireStoreAdmin(ctx).id, a.id, a.message),
    storeSetSupportTicketStatus: (_p: unknown, a: { id: string; status: StoreTicketStatus }, ctx: GraphQLContext) =>
      storeTicketService.setStatus(requireStoreAdmin(ctx).id, a.id, a.status),
  },
};
