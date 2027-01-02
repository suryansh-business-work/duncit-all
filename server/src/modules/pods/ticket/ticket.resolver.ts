import QRCode from 'qrcode';
import { ticketService } from './ticket.service';
import { walletService } from './wallet/wallet.service';
import type { GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole } from '@middleware/rbac';
import { consoleReaders } from '@modules/portals/console-access';

const ADMIN_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'FINANCE_MANAGER'];
/** The Pods console's Event Tickets table also reads for `ALL_PODS_ACCESS`. */
const TICKETS_TABLE_READ = [...ADMIN_RW, ...consoleReaders('POD')];

export const eventTicketResolvers = {
  // Only whoever may already read the ticket's token gets here, and the picture holds nothing else.
  EventTicket: {
    qr_token_image: (ticket: { qr_token: string }) => QRCode.toDataURL(ticket.qr_token, { width: 512, margin: 4 }),
  },
  Query: {
    myEventTickets: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return ticketService.listForUser(u.id);
    },
    myEventTicketForPod: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return ticketService.forPodAndUser(args.pod_doc_id, u.id);
    },
    eventTicketPdfBase64: (_p: unknown, args: { ticket_doc_id: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return ticketService.pdfBase64(args.ticket_doc_id, u.id, hasRole(u, ADMIN_RW));
    },
    // Own ticket only: the service looks the ticket up by the caller's id.
    myEventTicketWalletLinks: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return walletService.linksForPod(args.pod_doc_id, u.id);
    },
    eventTickets: (_p: unknown, args: { filter?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return ticketService.listAdmin(args.filter);
    },
    eventTicketsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, TICKETS_TABLE_READ);
      return ticketService.table(args.query);
    },
    eventTicket: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return ticketService.getById(args.id);
    },
  },
  Mutation: {
    verifyEventTicketQr: (_p: unknown, args: { token: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      return ticketService.verify(args.token);
    },
    checkInEventTicket: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const u = requireRole(ctx, ADMIN_RW);
      return ticketService.checkIn(args.input, u.id);
    },
    // No role gate: the pod's own host/co-host is the authority here, and
    // ticketService.hostScan asserts exactly that before touching the ticket.
    hostScanPodTicket: (
      _p: unknown,
      args: { pod_doc_id: string; token: string; companions?: unknown },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      // `companions` MUST reach the service: the second scan of a multi-seat
      // ticket exists only to deliver them, and dropping the argument here
      // turned that scan into a no-op that asked for the group forever.
      return ticketService.hostScan(args.pod_doc_id, args.token, u.id, args.companions);
    },
    // Authorisation is the service's own assertClubAdminForPod — CLUB_ADMIN is
    // a membership of a club, not a role on the user, so requireRole cannot
    // express it.
    clubAdminForceAttendance: (
      _p: unknown,
      args: {
        pod_doc_id: string;
        membership_id: string;
        otp_challenge_id?: string | null;
        companions?: unknown;
      },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return ticketService.clubAdminForceAttendance(
        args.pod_doc_id,
        args.membership_id,
        { id: u.id, roles: u.roles ?? [] },
        // Both are optional and independent: a code proves the attendee, the
        // names account for the seats. Dropping either here is how the mutation
        // would silently ignore half of what the admin just filled in.
        { otpChallengeId: args.otp_challenge_id ?? null, companions: args.companions }
      );
    },
  },
};
