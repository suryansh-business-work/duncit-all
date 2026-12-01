import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { CODE_PROMPTS } from '@modules/ai/prompt/catalog';
import { askDuncitAnalytics } from '../analytics/askDuncit.analytics';
import { askDuncitAdminTables, type AuditPreset } from '../admin/askDuncit.adminTables';
import { promptPreview, type PreviewInput } from '../admin/askDuncit.promptPreview';
import { askDuncitToolsAdmin, type ToolAccess } from '../admin/askDuncit.toolsAdmin';
import { askDuncitTurnLog, type TurnOutcome } from '../admin/askDuncit.turnLog';
import { askDuncitUsersAdmin, pubUser } from '../admin/askDuncit.usersAdmin';
import type { AskDuncitRoleKey } from '../askDuncit.constants';
import { verifyAuditHash } from '../audit/askDuncitAudit.hash';
import { AskDuncitAuditModel, type IAskDuncitAudit } from '../audit/askDuncitAudit.model';
import { askDuncitContextBlocks, type ContextBlockInput } from '../context/askDuncit.contextBlocks';
import type { IAskDuncitContextBlock } from '../context/askDuncitContextBlock.model';
import type { ReviewStatus } from '../conversation/askDuncitMessage.model';
import { guardRules, inspectUserInput } from '../guard/askDuncit.guard';
import { askDuncitKnowledge, type KnowledgeInput } from '../knowledge/askDuncit.knowledge';
import type { IAskDuncitKnowledge } from '../knowledge/askDuncitKnowledge.model';
import { operatorActor, requireAskDuncitControl, requireAskDuncitOperator } from '../rbac/askDuncit.access';
import { askDuncitSettingsService } from '../settings/askDuncitSettings.service';
import type {
  AskDuncitContextSources,
  AskDuncitGuard,
  AskDuncitRolePolicyInput,
  AskDuncitSettingsInput,
} from '../settings/askDuncitSettings.types';
import { askDuncitUsers, type UserOverridesInput } from '../users/askDuncitUser.service';

/**
 * The AI portal's Ask Duncit API. Operator gate on reads and day-to-day edits;
 * the Control Center gate (SUPER_ADMIN) on anything that changes what the
 * assistant may do for people.
 */

type Q = { query?: TableQueryInput | null };

const pubArticle = (a: IAskDuncitKnowledge, withBody = true) => ({
  id: String(a._id),
  title: a.title,
  body: withBody ? a.body : null,
  kind: a.kind,
  audience_roles: a.audience_roles,
  tags: a.tags,
  locale: a.locale,
  status: a.status,
  version: a.version,
  hits: a.hits,
  updated_at: a.updated_at ? new Date(a.updated_at).toISOString() : null,
});

const plain = <T>(doc: T): T => {
  const withToObject = doc as T & { toObject?: () => T };
  return typeof withToObject.toObject === 'function' ? withToObject.toObject() : doc;
};

const pubBlock = (block: IAskDuncitContextBlock) => ({
  id: String(block._id),
  title: block.title,
  body: block.body,
  enabled: block.enabled,
  priority: block.priority,
  audience_roles: block.audience_roles,
  user_ids: block.user_ids,
  surfaces: block.surfaces,
  entity_types: block.entity_types,
  starts_at: block.starts_at ? new Date(block.starts_at).toISOString() : null,
  ends_at: block.ends_at ? new Date(block.ends_at).toISOString() : null,
  used: block.used ?? 0,
  updated_at: block.updated_at ? new Date(block.updated_at).toISOString() : null,
});

/** The longest message the prompt-injection test reads — what a person can send at most. */
const GUARD_TEST_CHARS = 8000;

const ASK_DUNCIT_PROMPT_KEYS = CODE_PROMPTS.filter((p) => p.key.startsWith('ask_duncit.')).map((p) => p.key);

const days = (value: number | null | undefined, fallback = 30) => Math.min(Math.max(value ?? fallback, 1), 365);

export const askDuncitAdminResolvers = {
  Query: {
    askDuncitSettings: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitSettingsService.get();
    },
    askDuncitDashboard: (_: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAnalytics.dashboard(days(args.days));
    },
    askDuncitCost: (_: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAnalytics.cost(days(args.days));
    },
    askDuncitAuditTable: (_: unknown, args: Q & { preset?: AuditPreset | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAdminTables.audit(args.query, args.preset ?? 'ALL');
    },
    askDuncitVerifyAudit: async (_: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      if (!Types.ObjectId.isValid(args.id)) return false;
      const row = await AskDuncitAuditModel.findById(args.id).lean<IAskDuncitAudit>();
      return row ? verifyAuditHash(row) : false;
    },
    askDuncitConversationsTable: (_: unknown, args: Q & { live?: boolean | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAdminTables.conversations(args.query, Boolean(args.live));
    },
    askDuncitConversationDetail: (_: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAdminTables.conversation(args.id);
    },
    askDuncitFeedbackTable: (_: unknown, args: Q, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitAdminTables.feedback(args.query);
    },
    askDuncitKnowledgeTable: async (_: unknown, args: Q, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      const page = await askDuncitKnowledge.table(args.query);
      return { rows: page.docs.map((d) => pubArticle(plain(d), false)), total: page.total, page: page.page, page_size: page.page_size };
    },
    askDuncitKnowledgeArticle: async (_: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      const doc = await askDuncitKnowledge.get(args.id);
      return doc ? pubArticle(doc) : null;
    },
    askDuncitToolTable: (_: unknown, args: Q & { role: AskDuncitRoleKey; days?: number | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitToolsAdmin.table(args.role, args.query, days(args.days));
    },
    askDuncitToolCategories: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitToolsAdmin.categories();
    },
    askDuncitPromptKeys: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return ASK_DUNCIT_PROMPT_KEYS;
    },
    askDuncitToolSummary: (_: unknown, args: { role: AskDuncitRoleKey }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitToolsAdmin.summary(args.role);
    },
    askDuncitTurnTable: (_: unknown, args: Q & { outcome?: TurnOutcome | null; user_id?: string | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitTurnLog.table(args.query, { outcome: args.outcome, user_id: args.user_id });
    },
    askDuncitTurn: (_: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitTurnLog.detail(args.id);
    },
    askDuncitUsersTable: (_: unknown, args: Q, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitUsersAdmin.table(args.query);
    },
    askDuncitUser: (_: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitUsersAdmin.detail(args.user_id);
    },
    askDuncitUserToolTable: (_: unknown, args: Q & { user_id: string; role?: AskDuncitRoleKey | null }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return askDuncitUsersAdmin.tools(args.user_id, args.role, args.query);
    },
    askDuncitPeople: (_: unknown, args: { search: string }, ctx: GraphQLContext) => {
      requireAskDuncitControl(ctx);
      return askDuncitUsersAdmin.people(args.search);
    },
    askDuncitGuardRules: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return guardRules((await askDuncitSettingsService.get()).guard);
    },
    askDuncitGuardTest: async (_: unknown, args: { text: string }, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      const verdict = inspectUserInput(String(args.text ?? '').slice(0, GUARD_TEST_CHARS), (await askDuncitSettingsService.get()).guard);
      return { blocked: verdict.blocked, escalation: verdict.escalation, rules: [...new Set(verdict.flags.map((flag) => flag.rule))], text: verdict.text };
    },
    askDuncitContextBlocksTable: async (_: unknown, args: Q, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      const page = await askDuncitContextBlocks.table(args.query);
      return { rows: page.docs.map((d) => pubBlock(plain(d))), total: page.total, page: page.page, page_size: page.page_size };
    },
    askDuncitPromptPreview: (_: unknown, args: PreviewInput, ctx: GraphQLContext) => {
      requireAskDuncitOperator(ctx);
      return promptPreview(args);
    },
  },
  Mutation: {
    updateAskDuncitModelSettings: (_: unknown, args: { input: AskDuncitSettingsInput }, ctx: GraphQLContext) =>
      askDuncitSettingsService.update(args.input, operatorActor(requireAskDuncitOperator(ctx))),
    createAskDuncitKnowledge: async (_: unknown, args: { input: KnowledgeInput }, ctx: GraphQLContext) =>
      pubArticle(await askDuncitKnowledge.create(args.input, operatorActor(requireAskDuncitOperator(ctx)))),
    updateAskDuncitKnowledge: async (_: unknown, args: { id: string; input: KnowledgeInput }, ctx: GraphQLContext) =>
      pubArticle(await askDuncitKnowledge.update(args.id, args.input, operatorActor(requireAskDuncitOperator(ctx)))),
    deleteAskDuncitKnowledge: (_: unknown, args: { id: string }, ctx: GraphQLContext) =>
      askDuncitKnowledge.remove(args.id, operatorActor(requireAskDuncitOperator(ctx))),
    reviewAskDuncitFeedback: (
      _: unknown,
      args: { message_id: string; status: ReviewStatus; note?: string | null; add_to_knowledge?: boolean | null },
      ctx: GraphQLContext
    ) =>
      askDuncitAdminTables.reviewFeedback(operatorActor(requireAskDuncitOperator(ctx)), args.message_id, args.status, args.note ?? '', Boolean(args.add_to_knowledge)),
    updateAskDuncitControl: (_: unknown, args: { input: AskDuncitSettingsInput }, ctx: GraphQLContext) =>
      askDuncitSettingsService.update(args.input, operatorActor(requireAskDuncitControl(ctx))),
    setAskDuncitKillSwitch: (_: unknown, args: { on: boolean; reason?: string | null; role?: AskDuncitRoleKey | null }, ctx: GraphQLContext) => {
      const actor = operatorActor(requireAskDuncitControl(ctx));
      if (args.role) return askDuncitSettingsService.updateRole(args.role, { kill_switch: args.on }, actor);
      return askDuncitSettingsService.update({ kill_switch: args.on, kill_switch_reason: args.reason ?? '' }, actor);
    },
    updateAskDuncitRolePolicy: (_: unknown, args: { role: AskDuncitRoleKey; input: AskDuncitRolePolicyInput }, ctx: GraphQLContext) =>
      askDuncitSettingsService.updateRole(args.role, args.input, operatorActor(requireAskDuncitControl(ctx))),
    resetAskDuncitRolePolicy: (_: unknown, args: { role: AskDuncitRoleKey }, ctx: GraphQLContext) =>
      askDuncitSettingsService.resetRole(args.role, operatorActor(requireAskDuncitControl(ctx))),
    setAskDuncitToolAccess: (
      _: unknown,
      args: { role: AskDuncitRoleKey; tool: string; access: ToolAccess; force_approval?: boolean | null },
      ctx: GraphQLContext
    ) => askDuncitToolsAdmin.setAccess(args.role, args.tool, args.access, args.force_approval ?? null, operatorActor(requireAskDuncitControl(ctx))),
    updateAskDuncitGuard: (_: unknown, args: { input: Partial<AskDuncitGuard> }, ctx: GraphQLContext) =>
      askDuncitSettingsService.update({ guard: args.input }, operatorActor(requireAskDuncitControl(ctx))),
    updateAskDuncitContext: (_: unknown, args: { input: Partial<AskDuncitContextSources> }, ctx: GraphQLContext) =>
      askDuncitSettingsService.update({ context: args.input }, operatorActor(requireAskDuncitOperator(ctx))),
    createAskDuncitContextBlock: async (_: unknown, args: { input: ContextBlockInput }, ctx: GraphQLContext) =>
      pubBlock(await askDuncitContextBlocks.create(args.input, operatorActor(requireAskDuncitOperator(ctx)))),
    updateAskDuncitContextBlock: async (_: unknown, args: { id: string; input: ContextBlockInput }, ctx: GraphQLContext) =>
      pubBlock(await askDuncitContextBlocks.update(args.id, args.input, operatorActor(requireAskDuncitOperator(ctx)))),
    deleteAskDuncitContextBlock: (_: unknown, args: { id: string }, ctx: GraphQLContext) =>
      askDuncitContextBlocks.remove(args.id, operatorActor(requireAskDuncitOperator(ctx))),
    updateAskDuncitUserAccess: async (_: unknown, args: { user_id: string; input: UserOverridesInput }, ctx: GraphQLContext) =>
      pubUser(await askDuncitUsers.update(args.user_id, args.input, operatorActor(requireAskDuncitControl(ctx)))),
    resetAskDuncitUserAccess: async (_: unknown, args: { user_id: string }, ctx: GraphQLContext) =>
      pubUser(await askDuncitUsers.reset(args.user_id, operatorActor(requireAskDuncitControl(ctx)))),
    setAskDuncitUserToolAccess: async (_: unknown, args: { user_id: string; tool: string; access: ToolAccess }, ctx: GraphQLContext) =>
      pubUser(await askDuncitToolsAdmin.setUserAccess(args.user_id, args.tool, args.access, operatorActor(requireAskDuncitControl(ctx)))),
  },
};
