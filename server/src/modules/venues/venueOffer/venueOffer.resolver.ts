import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole } from '@middleware/rbac';
import { consoleEditors, consoleReaders } from '@modules/portals/console-access';
import { venuePricingService } from '@modules/venues/venuePricing/venuePricing.service';
import { venueOfferService, type VenueOfferMoveTerms } from './venueOffer.service';
import { hostVenueRequestUpdates } from './venueOffer.hostUpdates';
import { requestCountersPerSide } from './venueOffer.limits';
import { venueOfferReviseService } from './venueOffer.revise';
import { venueOfferStaffService } from './venueOffer.staff';
import { isFreeArrangement, type VenueOfferRequest } from './venueOffer.types';
import type { PodTermsInput } from './venueOffer.hostTerms';
import { agreementPod, agreementViewFor } from './venueOffer.agreement.view';

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** Staff who may read a venue's record in the Venues console may read its booking terms. */
const VENUE_READ = consoleReaders('VENUE');

/** Who may price a venue offer with another host's pricing switches: pod staff, and club admins making a pod for a host. */
const QUOTE_FOR_HOST = [...consoleEditors('POD'), 'CLUB_ADMIN'];

type CalendarArgs = { venue_id: string; from: string; to: string; space_label?: string | null };
type MoveArgs = { terms: VenueOfferMoveTerms; note?: string | null; round?: number | null };
type PodTermsArgs = { pod_terms?: PodTermsInput | null };

export const venueOfferResolvers = {
  Query: {
    venueOfferQuote: (
      _p: unknown,
      args: { venue_id: string; offer: VenueOfferRequest; host_user_id?: string | null } & PodTermsArgs,
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      // Whose pricing switches price it: the caller's own, or — for pod staff
      // and club admins creating a pod for a host — that host's. Omitted = the
      // venue's own. Nothing but those two switches is read from that host.
      const hostUserId = args.host_user_id ?? null;
      if (hostUserId && hostUserId !== user.id && !hasRole(user, QUOTE_FOR_HOST)) {
        throw new GraphQLError("Only pod staff and club admins can price an offer with another host's settings", {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      // Create Pod's quote: priced from the venue's own minimum, as the offer it sends will be — FREE included.
      return venueOfferService.preview(args.venue_id, args.offer, undefined, {
        atVenueMinimum: true,
        allowFree: true,
        hostTerms: true,
        hostUserId,
        // The payout is the pod's host's: the one priced for, else the caller creating their own pod.
        podTerms: args.pod_terms ? { ...args.pod_terms, pod_type: args.offer.model === 'FREE' ? 'FREE' : 'PAID' } : null,
        payoutHostId: hostUserId ?? user.id,
      });
    },
    hostVenueRequestUpdates: (_p: unknown, _args: unknown, ctx: GraphQLContext) => hostVenueRequestUpdates(requireAuth(ctx).id),
    venueCounterQuote: (_p: unknown, args: { slot_id: string; terms: VenueOfferMoveTerms }, ctx: GraphQLContext) =>
      venueOfferService.counterPreview(requireAuth(ctx).id, args.slot_id, args.terms),
    hostCounterQuote: (_p: unknown, args: { pod_id: string; terms: VenueOfferMoveTerms } & PodTermsArgs, ctx: GraphQLContext) =>
      venueOfferService.hostCounterPreview(requireAuth(ctx).id, args.pod_id, args.terms, args.pod_terms),
    hostAcceptQuote: (_p: unknown, args: { pod_id: string } & PodTermsArgs, ctx: GraphQLContext) =>
      venueOfferService.hostAcceptPreview(requireAuth(ctx).id, args.pod_id, args.pod_terms),
    editCounterQuote: (_p: unknown, args: { pod_id: string; terms: VenueOfferMoveTerms }, ctx: GraphQLContext) =>
      venueOfferReviseService.editPreview(requireAuth(ctx).id, args.pod_id, args.terms),
    venueOfferCalendar: async (_p: unknown, args: CalendarArgs, ctx: GraphQLContext) => {
      requireAuth(ctx);
      const cal = await venuePricingService.calendar(args.venue_id, args.from, args.to, args.space_label);
      return {
        ...cal,
        // The host prices every booking: the venue's own model and limits do not apply.
        model: null,
        configured: true,
        booking_increment_minutes: 0,
        min_hours: 0,
        max_hours: 0,
        min_pax: 0,
        max_pax: 0,
        days: cal.days.map((d) => ({
          ...d,
          open: iso(d.open),
          close: iso(d.close),
          busy: d.busy.map((b) => ({ start: iso(b.start), end: iso(b.end) })),
          slots: [],
        })),
      };
    },
    adminVenueBookingTerms: (_p: unknown, args: { venue_id: string; limit?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, VENUE_READ);
      return venueOfferStaffService.bookingTerms(args.venue_id, args.limit);
    },
    podVenueOffer: (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) =>
      venueOfferService.forPod(requireAuth(ctx).id, args.pod_id),
  },
  Mutation: {
    counterVenueOffer: (_p: unknown, args: MoveArgs & { slot_id: string }, ctx: GraphQLContext) =>
      venueOfferService.counter(requireAuth(ctx).id, args.slot_id, args.terms, args.note, args.round),
    acceptVenueCounterOffer: (_p: unknown, args: { pod_id: string; round?: number | null } & PodTermsArgs, ctx: GraphQLContext) =>
      venueOfferService.hostAccept(requireAuth(ctx).id, args.pod_id, args.round, args.pod_terms),
    rejectVenueCounterOffer: (
      _p: unknown,
      args: { pod_id: string; reason?: string | null; round?: number | null },
      ctx: GraphQLContext
    ) => venueOfferService.hostReject(requireAuth(ctx).id, args.pod_id, args.reason, args.round),
    counterVenueOfferAsHost: (_p: unknown, args: MoveArgs & PodTermsArgs & { pod_id: string }, ctx: GraphQLContext) =>
      venueOfferService.hostCounter(requireAuth(ctx).id, args.pod_id, args.terms, args.note, args.round, args.pod_terms),
    editVenueOfferCounter: (_p: unknown, args: MoveArgs & { pod_id: string; round: number }, ctx: GraphQLContext) =>
      venueOfferReviseService.editCounter(requireAuth(ctx).id, args.pod_id, args.terms, args.note, args.round),
    withdrawVenueOfferCounter: (_p: unknown, args: { pod_id: string; round: number }, ctx: GraphQLContext) =>
      venueOfferReviseService.withdrawCounter(requireAuth(ctx).id, args.pod_id, args.round),
  },
  VenueBookingOffer: {
    // One settings read per request, however many offers a list carries. A free
    // venue or a free pod is accepted or declined, never countered: none for either side.
    counters_per_side: (parent: { model?: string | null; free_pod?: boolean | null }, _a: unknown, ctx: GraphQLContext) =>
      isFreeArrangement(parent) ? Promise.resolve(0) : requestCountersPerSide(ctx),
    // The pod's own terms beside the venue's, and — once agreed — the contract as the caller's side reads it.
    ticket_price: async (parent: { pod_id?: string | null }, _a: unknown, ctx: GraphQLContext) =>
      (await agreementPod(ctx, parent.pod_id))?.pod_amount ?? null,
    min_paid_guests: async (parent: { pod_id?: string | null }, _a: unknown, ctx: GraphQLContext) =>
      (await agreementPod(ctx, parent.pod_id))?.min_paid_guests ?? null,
    agreement: async (parent: { pod_id?: string | null }, _a: unknown, ctx: GraphQLContext) =>
      agreementViewFor(await agreementPod(ctx, parent.pod_id), ctx.user?.id),
  },
};
