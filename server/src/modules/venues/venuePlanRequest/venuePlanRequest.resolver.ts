import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import { consoleEditors } from '@modules/portals/console-access';
import type { TableQueryInput } from '@utils/table-query';
import { venuePlanRequestService } from './venuePlanRequest.service';

/** Who reads and works the requests: the Venues console's own audience, as for the Venue Kit list. */
const VENUES_TEAM = consoleEditors('VENUE');

interface InputArgs<T = Record<string, unknown>> {
  input: T;
}

export const venuePlanRequestResolvers = {
  Query: {
    venuePlanRequestsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, VENUES_TEAM);
      return venuePlanRequestService.table(args.query);
    },

    venuePlanRequestSummary: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, VENUES_TEAM);
      return venuePlanRequestService.summary();
    },
  },

  Mutation: {
    submitVenuePlanRequest: (_p: unknown, args: InputArgs<CaptchaCarrier & Record<string, unknown>>, ctx: GraphQLContext) => {
      requireHuman(ctx, args.input);
      return venuePlanRequestService.submit(args.input);
    },

    setVenuePlanRequestStatus: (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      const user = requireRole(ctx, VENUES_TEAM);
      return venuePlanRequestService.setStatus(args.input, user.id);
    },
  },
};
