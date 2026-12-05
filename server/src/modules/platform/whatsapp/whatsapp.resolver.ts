import type { GraphQLContext } from '@context';
import { LOGS_READER, requireAuth, requireRole } from '@middleware/rbac';
import { deleteTemplate } from '@modules/platform/aisensy/aisensy.project';
import { createCampaignOnce, createTemplateOnce } from '@modules/platform/aisensy/aisensy.createGuard';
import { forgetCatalogue } from './delivery/delivery.catalogue';
import { whatsappAdminService } from './whatsapp.admin';
import { userWhatsappLog } from './whatsapp.userLog';
import type { WaDefaultKind } from './whatsapp.media';
import { whatsappPreferenceService } from './whatsapp.preference.service';
import { whatsappPreferenceLog } from './whatsapp.preference.log';
import type { OptOutReason } from '@modules/content/mailPreference/preferenceChange';
import type { TableQueryInput } from '@utils/table-query';

/**
 * Who may do what.
 *
 * The Communications console is the audience for all of the messaging tooling. The
 * per-person switches need only a signed-in account — they are that person's
 * own settings, and the service resolves the number from the account rather
 * than trusting anything the client sends.
 */
const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'];
// One automatic message, as the WhatsApp log opens it — the Logs console too.
const LOG_READ = [...ADMIN_ROLES, LOGS_READER];
// Who stopped WhatsApp messages and why: the same readers as the mail half of the page.
const PREFERENCE_LOG_READ = [...ADMIN_ROLES, 'MARKETING_MANAGER'];
// A campaign is written in the Marketing console too, with a template of its own when it needs one.
const TEMPLATE_WRITERS = [...ADMIN_ROLES, 'MARKETING_MANAGER'];

export const waAutomationResolvers = {
  Query: {
    whatsappScenarios: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.scenarios();
    },
    whatsappMessageLog: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return whatsappAdminService.logById(args.id);
    },
    userWhatsappMessageLogs: (_p: unknown, args: { user_id: string; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return userWhatsappLog(args.user_id, args.query);
    },
    whatsappDefaultMedia: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.defaultMedia();
    },
    myWhatsappPreference: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return whatsappPreferenceService.mine(user.id);
    },
    whatsappPreferenceLogsTable: (
      _p: unknown,
      args: { query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, PREFERENCE_LOG_READ);
      return whatsappPreferenceLog.table(args.query);
    },
    whatsappPreferenceLogDetail: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, PREFERENCE_LOG_READ);
      return whatsappPreferenceLog.detail(args.id);
    },
  },

  Mutation: {
    setWhatsappScenarioEnabled: (
      _p: unknown,
      args: { event_key: string; enabled: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.setEnabled(args.event_key, args.enabled, user.id);
    },
    reconcileWhatsappScenarios: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.reconcile(user.id);
    },
    provisionWhatsappScenario: (
      _p: unknown,
      args: { event_key: string },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.provision(args.event_key, user.id);
    },
    setWhatsappScenarioMedia: (
      _p: unknown,
      args: { event_key: string; url: string; filename?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.setMedia(args.event_key, args.url, args.filename ?? '', user.id);
    },
    setWhatsappDefaultMedia: (
      _p: unknown,
      args: { kind: WaDefaultKind; url: string; filename?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return whatsappAdminService.setDefaultMedia(
        args.kind,
        args.url,
        args.filename ?? '',
        user.id
      );
    },
    setMyWhatsappPreference: (
      _p: unknown,
      args: { category: string; enabled: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return whatsappPreferenceService.setMine(user.id, args.category, args.enabled);
    },
    setAllMyWhatsappPreferences: (
      _p: unknown,
      args: { enabled: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return whatsappPreferenceService.setAllMine(user.id, args.enabled);
    },
    noteMyWhatsappOptOutReason: (_p: unknown, args: { reason: OptOutReason }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return whatsappPreferenceService.noteReason(user.id, args.reason);
    },

    // AiSensy is the system of record for templates and campaigns — these write
    // straight through and store nothing locally, which is why there is no
    // "draft" collection and no sync job to drift. The `Once` wrappers refuse a
    // name AiSensy already has or another request is creating (aisensy.createGuard).
    createAisensyTemplate: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, TEMPLATE_WRITERS);
      return createTemplateOnce({
        name: args.input.name,
        category: args.input.category,
        language: args.input.language,
        type: args.input.type,
        body: args.input.body,
        sample: args.input.sample,
        headerText: args.input.header_text ?? undefined,
        footerText: args.input.footer_text ?? undefined,
      });
    },
    createAisensyCampaign: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, TEMPLATE_WRITERS);
      return createCampaignOnce(args.input.template_name, args.input.campaign_name);
    },
    deleteAisensyTemplate: async (_p: unknown, args: { template_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      const deleted = await deleteTemplate(args.template_id);
      // The delivery log and the MCP read templates from a short-lived copy; it must not keep the deleted one.
      forgetCatalogue();
      return deleted;
    },
  },
};
