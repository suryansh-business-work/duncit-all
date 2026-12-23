import type { GraphQLContext } from '@context';
import { FINANCE_READER, requireRole } from '@middleware/rbac';
import { consoleEditors } from '@modules/portals/console-access';
import type { TableQueryInput } from '@utils/table-query';
import { slackAlertService, type SlackAlertRouteInput } from './slackAlert.service';
import type { SlackAlertPortal } from './slackAlert.events';

/**
 * Who may see and change each console's Slack alerts.
 *
 * Support picks its own channels the way it already did for Reported Problems.
 * Finance's analyst seat may read where alerts go but not move them — routing
 * money alerts is a manager's decision. Communications owns Slack as a whole,
 * so it may do both for either console, and alone reads the delivery logs.
 */
const COMMS = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'];
const READ: Record<SlackAlertPortal, readonly string[]> = {
  SUPPORT: [...COMMS, 'SUPPORT_MANAGER', 'SUPPORT_USER'],
  FINANCE: [...COMMS, 'FINANCE_MANAGER', FINANCE_READER],
  ONBOARDING: [...COMMS, 'ONBOARDING_MANAGER'],
  VENUES: [...COMMS, ...consoleEditors('VENUE')],
};
const WRITE: Record<SlackAlertPortal, readonly string[]> = {
  SUPPORT: [...COMMS, 'SUPPORT_MANAGER', 'SUPPORT_USER'],
  FINANCE: [...COMMS, 'FINANCE_MANAGER'],
  ONBOARDING: [...COMMS, 'ONBOARDING_MANAGER'],
  // The venues team that works the plan requests picks where they are posted, as Support does.
  VENUES: [...COMMS, ...consoleEditors('VENUE')],
};

export const slackAlertResolvers = {
  Query: {
    slackAlertSettings: (_p: unknown, args: { portal: SlackAlertPortal }, ctx: GraphQLContext) => {
      requireRole(ctx, READ[args.portal]);
      return slackAlertService.settings(args.portal);
    },
    slackAlertLogs: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, COMMS);
      return slackAlertService.logs(args.query);
    },
    slackAlertLogSummary: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMS);
      return slackAlertService.logSummary();
    },
  },
  Mutation: {
    updateSlackAlertRoutes: (
      _p: unknown,
      args: { portal: SlackAlertPortal; routes: SlackAlertRouteInput[] },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, WRITE[args.portal]);
      return slackAlertService.update(args.portal, args.routes, user.id);
    },
    sendSlackAlertTest: (_p: unknown, args: { portal: SlackAlertPortal; event: string }, ctx: GraphQLContext) => {
      requireRole(ctx, WRITE[args.portal]);
      return slackAlertService.sendTest(args.portal, args.event);
    },
  },
};
