import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { UserModel } from '@modules/access/user/user.model';
import type { TableQueryInput } from '@utils/table-query';
import { mailPreferenceAnalytics } from './mailPreference.analytics';
import { mailPreferenceService } from './mailPreference.service';
import { verifyMailPreferenceToken } from './mailPreference.token';
import type { OptOutReason, PreferenceTrigger } from './preferenceChange';

/**
 * Who reads the analytics. The page is the Communications console's, so
 * COMMUNICATIONS_MANAGER is the point of it; MARKETING_MANAGER owns the
 * consequence of an opt-out and keeps the read; the two admin roles answer for
 * the platform's reach when somebody asks why it dropped.
 */
const ANALYTICS_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER'];

type RefArg = { ref?: string | null };

/** What a change made from a signed-in settings screen is recorded as. */
const fromSettings = (trigger: PreferenceTrigger, args: RefArg) => ({ trigger, ref: args.ref });

/**
 * The address the signed-in person's preferences belong to.
 *
 * Read from the account rather than from the token: a token is issued once and
 * carried for weeks, so somebody who changed their email would otherwise edit
 * the preferences of an address they no longer own.
 */
async function myEmail(ctx: GraphQLContext): Promise<string> {
  const actor = requireAuth(ctx);
  const user = await UserModel.findById(actor.id).select('auth.email').lean();
  const email = user?.auth?.email ?? '';
  if (!email) {
    throw new GraphQLError('Your account has no email address', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return email;
}

/** The address an unsubscribe link is for, or a refusal. */
function tokenEmail(args: { e: string; t: string }): string {
  const email = verifyMailPreferenceToken(args.e, args.t);
  if (!email) {
    throw new GraphQLError('This unsubscribe link is not valid any more', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  return email;
}

export const mailPreferenceResolvers = {
  Query: {
    myMailPreferences: async (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      mailPreferenceService.forEmail(await myEmail(ctx)),

    mailPreferencesByToken: (_p: unknown, args: { e: string; t: string }) =>
      mailPreferenceService.forEmail(tokenEmail(args)),

    mailPreferenceAnalytics: (
      _p: unknown,
      args: { range_days?: number | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ANALYTICS_ROLES);
      return mailPreferenceAnalytics.summary(args.range_days);
    },

    mailPreferenceLogsTable: (
      _p: unknown,
      args: { query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ANALYTICS_ROLES);
      return mailPreferenceAnalytics.logsTable(args.query);
    },

    mailPreferenceLogDetail: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ANALYTICS_ROLES);
      return mailPreferenceAnalytics.logDetail(args.id);
    },
  },

  Mutation: {
    setMyMailPreference: async (
      _p: unknown,
      args: { category: string; enabled: boolean } & RefArg,
      ctx: GraphQLContext
    ) =>
      mailPreferenceService.set({
        email: await myEmail(ctx),
        category: args.category,
        enabled: args.enabled,
        ...fromSettings('SETTINGS', args),
      }),

    setAllMyMailPreferences: async (
      _p: unknown,
      args: { enabled: boolean } & RefArg,
      ctx: GraphQLContext
    ) =>
      mailPreferenceService.setAll({
        email: await myEmail(ctx),
        enabled: args.enabled,
        ...fromSettings('SETTINGS_ALL', args),
      }),

    setMailPreferenceByToken: (
      _p: unknown,
      args: { e: string; t: string; category: string; enabled: boolean } & RefArg
    ) =>
      mailPreferenceService.set({
        email: tokenEmail(args),
        category: args.category,
        enabled: args.enabled,
        trigger: 'UNSUBSCRIBE_LINK',
        ref: args.ref,
      }),

    unsubscribeAllByToken: (_p: unknown, args: { e: string; t: string } & RefArg) =>
      mailPreferenceService.setAll({
        email: tokenEmail(args),
        enabled: false,
        trigger: 'UNSUBSCRIBE_LINK_ALL',
        ref: args.ref,
      }),

    noteMyMailOptOutReason: async (_p: unknown, args: { reason: OptOutReason }, ctx: GraphQLContext) =>
      mailPreferenceService.noteReason(await myEmail(ctx), args.reason),

    noteMailOptOutReasonByToken: (
      _p: unknown,
      args: { e: string; t: string; reason: OptOutReason }
    ) => mailPreferenceService.noteReason(tokenEmail(args), args.reason),
  },
};
