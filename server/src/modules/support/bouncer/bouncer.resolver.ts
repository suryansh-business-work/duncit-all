import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import type { TableFilterInput } from '@utils/table-query';
import { bouncerService } from './bouncer.service';
import { assertFeatureEnabled, isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import type { PodFeedbackReminderChoice } from './bouncer.model';

// Bouncer monitoring now lives in the Support portal, so the agent-side
// queries/mutations are gated to support roles instead of city admins.
const ADMIN_ROLES = ['SUPER_ADMIN', 'SUPPORT_MANAGER', 'SUPPORT_USER'];

// A pod's ratings are read from the Admin panel's pod pages, which support
// agents never open — so that one read answers to the pod-side roles too.
const POD_READ_ROLES = [...ADMIN_ROLES, 'CITY_ADMIN', 'ZONAL_ADMIN'];

export const bouncerResolvers = {
  Query: {
    bouncerSupportTarget: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return bouncerService.getSupportTarget();
    },
    bouncerSosAlerts: (
      _p: unknown,
      args: {
        status?: any;
        search?: string;
        page?: number;
        page_size?: number;
        sort_by?: string;
        sort_dir?: string;
        filters?: TableFilterInput[];
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return bouncerService.listSos({
        status: args.status,
        search: args.search,
        page: args.page,
        page_size: args.page_size,
        sort_by: args.sort_by,
        sort_dir: args.sort_dir,
        filters: args.filters,
      });
    },
    bouncerCallbackRequests: (
      _p: unknown,
      args: {
        status?: any;
        search?: string;
        page?: number;
        page_size?: number;
        sort_by?: string;
        sort_dir?: string;
        filters?: TableFilterInput[];
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return bouncerService.listCallbacks({
        status: args.status,
        search: args.search,
        page: args.page,
        page_size: args.page_size,
        sort_by: args.sort_by,
        sort_dir: args.sort_dir,
        filters: args.filters,
      });
    },
    bouncerSosAlert: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return bouncerService.getSos(args.id);
    },
    bouncerCallbackRequest: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return bouncerService.getCallback(args.id);
    },
    bouncerFeedback: (_p: unknown, args: { limit?: number }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return bouncerService.listFeedback(args.limit ?? 100);
    },
    podFeedbackSummary: (
      _p: unknown,
      args: { pod_id: string; limit?: number },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, POD_READ_ROLES);
      return bouncerService.podFeedback(args.pod_id, args.limit ?? 20);
    },
    myActiveBouncerSos: (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return bouncerService.getMyActiveSos(user.id, args.pod_id);
    },
    myCallbackRequests: (_p: unknown, args: { limit?: number }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return bouncerService.listMyCallbacks(user.id, args.limit ?? 100);
    },
    myPendingPodFeedback: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      // Off, there is simply nothing to ask: the prompt never opens.
      if (!(await isFeatureEnabled(SUPPORT_FLAG.POD_FEEDBACK))) return null;
      return bouncerService.getPendingPodFeedback(user.id);
    },
    podFeedbackForm: (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return bouncerService.getPodFeedbackForm(user.id, args.pod_id);
    },
  },
  Mutation: {
    raiseBouncerSos: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.SOS);
      return bouncerService.raiseSos(user.id, args.input);
    },
    acknowledgeBouncerSos: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return bouncerService.acknowledgeSos(user.id, args.id);
    },
    resolveBouncerSos: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return bouncerService.resolveSos(user.id, args.id);
    },
    requestBouncerCallback: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.CALLBACK_REQUEST);
      return bouncerService.requestCallback(user.id, args.input);
    },
    markBouncerCallbackContacted: (
      _p: unknown,
      args: { id: string; duration_seconds?: number | null; conclusion?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return bouncerService.markCallbackContacted(user.id, args.id, {
        duration_seconds: args.duration_seconds,
        conclusion: args.conclusion,
      });
    },
    closeBouncerCallback: (
      _p: unknown,
      args: { id: string; duration_seconds?: number | null; conclusion?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return bouncerService.closeCallback(user.id, args.id, {
        duration_seconds: args.duration_seconds,
        conclusion: args.conclusion,
      });
    },
    submitBouncerFeedback: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.POD_FEEDBACK);
      return bouncerService.submitFeedback(user.id, args.input);
    },
    remindPodFeedback: (
      _p: unknown,
      args: { pod_id: string; choice: PodFeedbackReminderChoice },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return bouncerService.remindPodFeedback(user.id, args.pod_id, args.choice);
    },
  },
};
