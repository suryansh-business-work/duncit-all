import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { shortLinkService, type ShortLinkUpdateInput } from './shortLink.service';
import { shortLinkPolicyService } from './shortLinkPolicy.service';
import { shortLinkJourneyService } from './shortLinkJourney.service';
import type { JourneyStep } from './shortLinkClick.model';
import type { ShareLinkTarget } from './shortLink.share';

/** Same gate as the rest of the marketing console. */
const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];

export const shortLinkResolvers = {
  Query: {
    shortLinkOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.options();
    },
    shortLinkCampaigns: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.campaigns();
    },
    shortLinksTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.table(args.query);
    },
    shortLink: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.byId(args.id);
    },
    shortLinkDestinationMeta: (
      _p: unknown,
      args: { destination_url: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.previewDestination(args.destination_url);
    },
    shortLinkCodeCheck: (_p: unknown, args: { code: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.checkCode(args.code);
    },
    // Public: what duncit.com/<code> already answers to anyone who opens it.
    shortLinkLive: (_p: unknown, args: { code: string }) => shortLinkService.isLive(args.code),
    shortLinkQr: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.qrDataUrl(args.id);
    },
    shortLinkStats: (_p: unknown, args: { id: string; days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.stats(args.id, args.days ?? 0);
    },
    shortLinkClicks: (
      _p: unknown,
      args: { id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.clicks(args.id, args.query);
    },
    shortLinkFunnel: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkJourneyService.funnel(args.id);
    },
    shortLinkJourneys: (
      _p: unknown,
      args: { id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkJourneyService.journeys(args.id, args.query);
    },
    shortLinkPolicy: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkPolicyService.read();
    },
  },
  Mutation: {
    // Deliberately ungated: most of this funnel happens before anyone signs
    // in. The worst a forged call can do is inflate one link's own numbers,
    // and requiring auth would make the anonymous half unmeasurable.
    recordShortLinkJourney: (
      _p: unknown,
      args: { click_id: string; step: JourneyStep },
      ctx: GraphQLContext
    ) =>
      // A funnel step joins a campaign click to an account — marketing
      // attribution, so it is written only with the caller's consent.
      ctx.consent.marketing
        ? shortLinkJourneyService.recordStep(args.click_id, args.step, ctx.user?.id ?? null)
        : false,
    // Ungated for the same reason the journey report is: a pod, a club or a
    // profile is shared by signed-out visitors too, and requiring a session
    // would leave exactly those shares untracked. `ref` names a thing, not a
    // destination, so the worst a forged call can do is mint the link that
    // thing would have got anyway. The signed-in caller is recorded as the
    // first sharer.
    shareLink: (
      _p: unknown,
      args: { target: ShareLinkTarget; ref: string },
      ctx: GraphQLContext
    ) => shortLinkService.share(args.target, args.ref, ctx.user?.id ?? null),
    createShortLink: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      // requireRole returns the authenticated user it just proved, so there is
      // no need to re-guard ctx.user for the author id.
      const user = requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.create(args.input, user.id);
    },
    updateShortLink: (
      _p: unknown,
      args: { id: string; input: ShortLinkUpdateInput },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.update(args.id, args.input);
    },
    setShortLinkActive: (
      _p: unknown,
      args: { id: string; is_active: boolean },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.setActive(args.id, args.is_active);
    },
    deleteShortLink: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.remove(args.id);
    },
    updateShortLinkPolicy: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return shortLinkPolicyService.update(args.input, user.id);
    },
    rotateShortLinkIpSalt: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return shortLinkPolicyService.rotateIpSalt(user.id);
    },
    purgeShortLinkClicks: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return shortLinkPolicyService.purge(user.id);
    },
    eraseShortLinkClicks: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return shortLinkService.eraseClicks(args.id);
    },
  },
};
