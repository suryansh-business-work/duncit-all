import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { googleOAuthCredentials, gmailRedirectUri } from '@modules/platform/mailAutomation/gmail.oauth';
import type { TableQueryInput } from '@utils/table-query';
import { warmupAccounts } from './warmup.accounts';
import { WARMUP_ROLES } from './warmup.constants';
import { warmupDashboard } from './warmup.dashboard';
import { checkDomain } from './warmup.dns';
import { runWarmupTick } from './warmup.engine';
import { WarmupMailboxModel } from './warmup.model';
import { getSettings, regenerateTag, updateSettings, type SettingsInput } from './warmup.settings';
import { mailboxRow, pubSettings, warmupTables } from './warmup.service';

/**
 * Email Warm-up, Communications › Email › Warm-up. Everything is for the
 * Communications managers (and super admins): the pool sends mail as company
 * mailboxes, so even reading it is kept to the people who run email. Every
 * field is an MCP tool too, behind the same gate.
 */

const actor = (ctx: GraphQLContext) => requireRole(ctx, WARMUP_ROLES).id;

const MAX_CHART_DAYS = 90;

/** Only a domain the pool sends from may be looked up: this is not a public DNS tool. */
async function poolDomain(domain: string): Promise<string> {
  const name = domain.trim().toLowerCase();
  const emails = await WarmupMailboxModel.find().select('email').lean<{ email: string }[]>();
  const inPool = name !== '' && emails.some((m) => m.email.endsWith(`@${name}`));
  if (!inPool) throw new GraphQLError('Pick the domain of a mailbox in the warm-up pool.', { extensions: { code: 'BAD_USER_INPUT', field: 'domain' } });
  return name;
}

export const emailWarmupResolvers = {
  Query: {
    emailWarmupDashboard: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      actor(ctx);
      const days = Math.min(MAX_CHART_DAYS, Math.max(1, Math.trunc(args.days ?? 14)));
      return warmupDashboard(days);
    },
    emailWarmupMailboxesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      actor(ctx);
      return warmupTables.mailboxes(args.query);
    },
    emailWarmupMessagesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      actor(ctx);
      return warmupTables.messages(args.query);
    },
    emailWarmupSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      return pubSettings(await getSettings());
    },
    emailWarmupSmtpSenders: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      return warmupAccounts.smtpSenders();
    },
    emailWarmupOAuthSetup: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      const [creds, redirect_uri] = await Promise.all([googleOAuthCredentials(), gmailRedirectUri()]);
      return { configured: creds !== null, redirect_uri };
    },
  },
  Mutation: {
    emailWarmupConnectUrl: (_p: unknown, args: { login_hint?: string | null }, ctx: GraphQLContext) =>
      warmupAccounts.connectUrl(actor(ctx), args.login_hint),
    emailWarmupAddSmtpSender: async (_p: unknown, args: { provider_id: string }, ctx: GraphQLContext) =>
      mailboxRow(await warmupAccounts.addSmtpSender(args.provider_id, actor(ctx))),
    emailWarmupSetEnabled: async (_p: unknown, args: { id: string; enabled: boolean }, ctx: GraphQLContext) =>
      mailboxRow(await warmupAccounts.setEnabled(args.id, args.enabled, actor(ctx))),
    emailWarmupUpdateCaps: async (_p: unknown, args: { id: string; input: { max_per_day?: number | null; reply_rate?: number | null } }, ctx: GraphQLContext) => {
      actor(ctx);
      return mailboxRow(await warmupAccounts.updateCaps(args.id, args.input));
    },
    emailWarmupRemoveMailbox: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => warmupAccounts.remove(args.id, actor(ctx)),
    emailWarmupUpdateSettings: async (_p: unknown, args: { input: SettingsInput }, ctx: GraphQLContext) =>
      pubSettings(await updateSettings(args.input, actor(ctx))),
    emailWarmupRegenerateTag: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => pubSettings(await regenerateTag(actor(ctx))),
    emailWarmupCheckDomain: async (_p: unknown, args: { domain: string }, ctx: GraphQLContext) => {
      actor(ctx);
      const result = await checkDomain(await poolDomain(args.domain));
      return { ...result, checked_at: result.checked_at.toISOString() };
    },
    emailWarmupRunNow: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      return (await runWarmupTick()).sent;
    },
  },
};
