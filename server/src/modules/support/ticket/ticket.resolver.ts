import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireAuth, requireRole, hasRole } from '@middleware/rbac';
import { ticketService } from './ticket.service';
import { ticketOrderSummary, type OrderItemTicketInput } from './ticket.orderItem';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import type { TranscriptFormat } from '@modules/support/transcript';
import type { TableFilterInput } from '@utils/table-query';

const SUPPORT_ROLES = ['SUPER_ADMIN', 'SUPPORT_MANAGER', 'SUPPORT_USER'];

/** Throws NOT_FOUND unless the caller owns the ticket or is a support agent. */
async function requireTicketAccess(ctx: GraphQLContext, ticketId: string) {
  const user = requireAuth(ctx);
  const isAgent = hasRole(user, SUPPORT_ROLES);
  if (isAgent) return;
  const ticket = await ticketService.getById(ticketId);
  if (ticket?.user.id !== user.id) {
    throw new GraphQLError('Ticket not found', { extensions: { code: 'NOT_FOUND' } });
  }
}

export const ticketResolvers = {
  // Reached only through a Ticket the caller was already allowed to read.
  TicketOrderItem: {
    order: (parent: { order_id: string }) => ticketOrderSummary(parent.order_id),
  },
  Query: {
    tickets: (
      _p: unknown,
      args: {
        status?: any;
        assignee_id?: string;
        search?: string;
        page?: number;
        page_size?: number;
        sort_by?: string;
        sort_dir?: string;
        priority_first?: any;
        filters?: TableFilterInput[];
        order_items_only?: boolean | null;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SUPPORT_ROLES);
      return ticketService.list({
        status: args.status,
        assigneeId: args.assignee_id,
        search: args.search,
        page: args.page,
        page_size: args.page_size,
        sort_by: args.sort_by,
        sort_dir: args.sort_dir,
        priority_first: args.priority_first,
        filters: args.filters,
        orderItemsOnly: args.order_items_only,
      });
    },
    ticket: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const ticket = await ticketService.getById(args.id);
      if (!ticket) return null;
      // Agents see any ticket; a regular user only their own.
      if (!hasRole(user, SUPPORT_ROLES) && ticket.user.id !== user.id) {
        return null;
      }
      return ticket;
    },
    myTickets: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return ticketService.listMine(user.id);
    },
    myOrderItemTickets: (_p: unknown, args: { order_id: string }, ctx: GraphQLContext) =>
      ticketService.listMineForOrder(requireAuth(ctx).id, args.order_id),
    ticketTranscript: async (
      _p: unknown,
      args: { ticket_id: string; format?: TranscriptFormat },
      ctx: GraphQLContext
    ) => {
      await requireTicketAccess(ctx, args.ticket_id);
      return ticketService.transcript(args.ticket_id, args.format ?? 'TXT');
    },
  },
  Mutation: {
    createTicket: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      // A payment ticket (raised when a payment fails) is never blocked: a
      // money problem must always reach support. Staff are never blocked.
      const exempt = hasRole(user, SUPPORT_ROLES) || args.input?.category === 'PAYMENT';
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_OPEN, exempt);
      return ticketService.createTicket(user.id, args.input);
    },
    createOrderItemTicket: async (_p: unknown, args: { input: OrderItemTicketInput }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_OPEN, hasRole(user, SUPPORT_ROLES));
      return ticketService.createOrderItemTicket(user.id, args.input);
    },
    replyToTicket: (
      _p: unknown,
      args: { ticket_id: string; body_html?: string; body_text: string; attachments?: string[] },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      return ticketService.replyToTicket(user.id, isAgent, args);
    },
    updateTicketStatus: (
      _p: unknown,
      args: { ticket_id: string; status: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SUPPORT_ROLES);
      return ticketService.updateStatus(args.ticket_id, args.status);
    },
    updateTicketPriority: (
      _p: unknown,
      args: { ticket_id: string; priority: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SUPPORT_ROLES);
      return ticketService.updatePriority(args.ticket_id, args.priority);
    },
    markTicketRead: async (_p: unknown, args: { ticket_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await requireTicketAccess(ctx, args.ticket_id);
      return ticketService.markRead(user.id, hasRole(user, SUPPORT_ROLES), args.ticket_id);
    },
    reopenTicket: async (_p: unknown, args: { ticket_id: string; reason?: string | null }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_REOPEN, isAgent);
      return ticketService.reopen(user.id, isAgent, args.ticket_id, args.reason ?? null);
    },
    resolveTicket: (_p: unknown, args: { ticket_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      return ticketService.resolve(user.id, isAgent, args.ticket_id);
    },
    submitTicketFeedback: async (
      _p: unknown,
      args: { ticket_id: string; rating: number; comment?: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_RATING);
      return ticketService.submitFeedback(user.id, args.ticket_id, {
        rating: args.rating,
        comment: args.comment,
      });
    },
    assignTicket: (
      _p: unknown,
      args: { ticket_id: string; assignee_id?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SUPPORT_ROLES);
      return ticketService.assign(args.ticket_id, args.assignee_id ?? null);
    },
    emailTicketTranscript: async (
      _p: unknown,
      args: { ticket_id: string; email: string; format?: TranscriptFormat },
      ctx: GraphQLContext
    ) => {
      await requireTicketAccess(ctx, args.ticket_id);
      return ticketService.emailTranscript(args.ticket_id, args.email, args.format ?? 'DOCX');
    },
  },
};
