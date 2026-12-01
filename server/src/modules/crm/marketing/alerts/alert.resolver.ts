import type { GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';
import { DM_ROLES, SETTINGS_MANAGE_ROLES } from '../social/social.conversation.resolver';
import { markSeen, saveAlertPrefs, type AlertPrefs } from './alert.prefs';
import { alertsFor } from './alert.service';

/**
 * The bell of everyone who works the Marketing console. A person reads and
 * changes only their own: no argument names anybody else. What waits for a
 * manager's yes is told to managers alone. Every check is here, on the server.
 */
type Ctx = GraphQLContext;

const caller = (ctx: Ctx) => {
  const user = requireRole(ctx, DM_ROLES);
  return { id: user.id, manager: hasRole(user, SETTINGS_MANAGE_ROLES) };
};

export const marketingAlertResolvers = {
  Query: {
    marketingAlerts: (_p: unknown, args: { limit?: number | null }, ctx: Ctx) => alertsFor(caller(ctx), args.limit),
  },
  Mutation: {
    markMarketingAlertsSeen: async (_p: unknown, args: { up_to?: string | null }, ctx: Ctx) => {
      const user = caller(ctx);
      await markSeen(user.id, args.up_to);
      return alertsFor(user, null);
    },
    saveMarketingAlertPrefs: async (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = caller(ctx);
      await saveAlertPrefs(user.id, args.input);
      return alertsFor(user, null);
    },
  },
  MarketingAlertPrefs: {
    muted_until: ({ muted_until: until }: AlertPrefs) => until?.toISOString() ?? null,
  },
};
