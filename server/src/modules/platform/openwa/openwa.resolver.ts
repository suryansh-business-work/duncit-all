import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { runnableCapability } from './capabilities/registry';
import { listOpenWaAccounts } from './openwa.accounts';
import { isSuperAdmin, requireLevel, requireManager, viaOf } from './openwa.access';
import { openWaAnalytics } from './openwa.analytics';
import { listAudit, recordAudit, type AuditFilter } from './openwa.audit';
import { coverageView } from './openwa.coverage-view';
import { diagnostics } from './openwa.diagnostics';
import type { OpenWaEvidence } from './openwa.envelope';
import { listEvents, type EventFilter } from './openwa.events';
import { chatHistory, type ChatHistoryAnswer, type HistoryInput } from './openwa.history';
import { runLiveChecks } from './openwa.live-checks';
import { auditSummary } from './openwa.redact';
import { runCapability } from './openwa.runner';
import { ASSIGNABLE_ROLES, getOpenWaSettings, updateOpenWaSettings, type OpenWaSettings } from './openwa.settings';
import { ensureWebhooks, webhookTarget } from './openwa.webhooks';
import type { CoverageFilter } from './openwa.coverage';

/**
 * Every field checks the person's seat on the server first (openwa.access.ts), whichever console or AI
 * client asked. openwaRead and openwaWrite run only registry capabilities, each in its own mode.
 */

const INPUT_MAX = 20_000;
const HISTORY_OP = 'MessageController_getChatHistory';

const invalid = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** The tool arguments: a JSON object, nothing else. */
export function parseInputJson(raw: string | null | undefined): Record<string, unknown> {
  if (!raw?.trim()) return {};
  if (raw.length > INPUT_MAX) throw invalid(`input_json may be at most ${INPUT_MAX} characters.`);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw invalid('input_json is not valid JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('input_json must be a JSON object of the tool’s arguments.');
  return value as Record<string, unknown>;
}

const nameOf = (user: AuthUser): string => user.email ?? user.id;

const withData = (evidence: OpenWaEvidence) => ({ ...evidence, data_json: evidence.data === null ? null : JSON.stringify(evidence.data) });

interface RunArgs {
  capability: string;
  input_json?: string | null;
  reason?: string | null;
}

async function run(ctx: GraphQLContext, args: RunArgs, mode: 'READ' | 'WRITE') {
  const settings = await getOpenWaSettings();
  const level = runnableCapability(args.capability)?.access ?? (mode === 'READ' ? 'READ' : 'WRITE');
  const user = requireLevel(ctx, level, settings);
  const reason = args.reason?.trim() ?? '';
  if (mode === 'WRITE' && !reason) throw invalid('Say why (reason): it is kept in the audit log.');
  const evidence = await runCapability({ capability: args.capability, input: parseInputJson(args.input_json), mode, user, userName: nameOf(user), via: viaOf(ctx), reason, settings });
  return withData(evidence);
}

async function history(ctx: GraphQLContext, input: HistoryInput, groupsOnly: boolean) {
  const started = Date.now();
  const settings = await getOpenWaSettings();
  const user = requireLevel(ctx, 'READ', settings);
  const answer: ChatHistoryAnswer = await chatHistory({ input, settings, groupsOnly });
  const { evidence } = answer;
  const id = await recordAudit({
    user_id: user.id,
    user_name: nameOf(user),
    via: viaOf(ctx),
    op: HISTORY_OP,
    tool: groupsOnly ? 'openwa_group_chat_history' : 'openwa_chat_history',
    access: 'READ',
    account_id: evidence.scope.account_id,
    chat_id: evidence.scope.chat_id,
    outcome: evidence.status === 'OK' ? 'OK' : 'FAILED',
    code: evidence.error?.code ?? null,
    http_status: evidence.error?.http_status ?? null,
    verification: evidence.verification,
    reason: '',
    input_summary: auditSummary({ ...input }),
    duration_ms: Date.now() - started,
    is_send: false,
  });
  return { ...answer, evidence: withData({ ...evidence, evidence_ids: [...evidence.evidence_ids, `audit:${id}`] }) };
}

const settingsView = (settings: OpenWaSettings) => ({ ...settings, assignable_roles: [...ASSIGNABLE_ROLES], webhook_url_set: webhookTarget() !== '' });

export const openwaResolvers = {
  Query: {
    openwaRead: (_p: unknown, args: RunArgs, ctx: GraphQLContext) => run(ctx, args, 'READ'),
    openwaChatHistory: (_p: unknown, args: { input: HistoryInput }, ctx: GraphQLContext) => history(ctx, args.input, false),
    openwaGroupChatHistory: (_p: unknown, args: { input: HistoryInput }, ctx: GraphQLContext) => history(ctx, args.input, true),
    openwaAccounts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const settings = await getOpenWaSettings();
      requireLevel(ctx, 'READ', settings);
      return listOpenWaAccounts(settings);
    },
    openwaCoverage: async (_p: unknown, args: { filter?: CoverageFilter | null }, ctx: GraphQLContext) => {
      const settings = await getOpenWaSettings();
      requireLevel(ctx, 'READ', settings);
      return coverageView(settings, args.filter ?? {});
    },
    openwaDiagnostics: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireManager(ctx);
      return diagnostics(await getOpenWaSettings());
    },
    openwaEvents: async (_p: unknown, args: { filter?: EventFilter | null; page?: number | null; page_size?: number | null }, ctx: GraphQLContext) => {
      requireLevel(ctx, 'READ', await getOpenWaSettings());
      return listEvents(args.filter ?? {}, args.page, args.page_size);
    },
    openwaAnalytics: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireManager(ctx);
      return openWaAnalytics(args.days);
    },
    openwaAuditLog: (_p: unknown, args: { filter?: AuditFilter | null; page?: number | null; page_size?: number | null }, ctx: GraphQLContext) => {
      requireManager(ctx);
      return listAudit(args.filter ?? {}, args.page, args.page_size);
    },
    openwaSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireManager(ctx);
      return settingsView(await getOpenWaSettings());
    },
  },
  Mutation: {
    openwaWrite: (_p: unknown, args: RunArgs, ctx: GraphQLContext) => run(ctx, args, 'WRITE'),
    updateOpenwaSettings: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireManager(ctx);
      return settingsView(await updateOpenWaSettings(args.input, { id: user.id, superAdmin: isSuperAdmin(user) }));
    },
    openwaEnsureWebhooks: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireManager(ctx);
      return ensureWebhooks();
    },
    runOpenwaLiveChecks: async (_p: unknown, args: { account_id?: string | null }, ctx: GraphQLContext) => {
      const user = requireManager(ctx);
      const settings = await getOpenWaSettings();
      return runLiveChecks({ user, userName: nameOf(user), via: viaOf(ctx), accountId: args.account_id ?? null, settings });
    },
  },
};
