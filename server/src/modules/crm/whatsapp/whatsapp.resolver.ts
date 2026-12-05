import { whatsappService, type WaConfigInput } from './whatsapp.service';
import { waAccounts } from './whatsapp.accounts';
import { whatsappData } from './whatsapp.data';
import { buildLeadsWorkbook, parseLeadsWorkbook } from './whatsapp.excel';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { WaConnectionDoc } from './whatsapp.model';
import { waEngineOptions } from './whatsapp.engines';
import type { WaQuery, WaSelection } from './whatsapp.filters';
import type { LeadEdit } from './whatsapp.leads';
import { toCommunity, toContact, toExtraction, toGroup, toUserLead } from './whatsapp.map';
import { matchedUserForPhone } from './whatsapp.users';
import { actor } from './whatsapp.ops.resolver';
import { plainProblemOrNull, withPlainProblems } from './whatsapp.problems';

const RW = [...CRM_RW];
/** Who may look at the linked numbers and their groups: CRM, and Communications, whose WhatsApp page runs the same groups. Linking a number stays CRM's. */
const READ = [...CRM_RW, 'COMMUNICATIONS_MANAGER'];
/** Linking a number and reading the linked ones: CRM, and the Agents console, whose WhatsApp bots run on the same numbers. Logging a number out stays CRM's. */
const LINK = [...CRM_RW, 'AGENTS_MANAGER'];
const LINK_READ = [...READ, 'AGENTS_MANAGER'];
/** What older CRM builds get in place of a key they never showed. */
const MASKED_KEY = '********';

type Page = { items: any[]; total: number; page: number; page_size: number };
const toPage = (p: Page, mapFn: (d: any) => any) => ({
  items: p.items.map(mapFn),
  total: p.total,
  page: p.page,
  page_size: p.page_size,
});

const toSyncResult = (c: {
  communities: number;
  groups: number;
  total: number;
  leads_created: number;
  valid: number;
  invalid: number;
  duplicates: number;
}) => ({
  communities: c.communities,
  groups: c.groups,
  contacts: c.total,
  leads: c.leads_created,
  valid: c.valid,
  invalid: c.invalid,
  duplicates: c.duplicates,
});

type AccountArg = { account_id?: string | null };

/** Public-safe view of an account — the gateway's key never leaves the server. */
function toConnection(conn: WaConnectionDoc) {
  return {
    id: conn.key,
    base_url: conn.base_url ?? '',
    session_id: conn.session_id ?? 'duncit-crm',
    has_api_key: !!conn.api_key,
    status: conn.status ?? 'DISCONNECTED',
    phone: conn.phone ?? null,
    name: conn.push_name || null,
    is_linked: !!conn.phone,
    engine: conn.engine,
    last_error: plainProblemOrNull(conn.last_error),
    connected_at: conn.connected_at ? new Date(conn.connected_at).toISOString() : null,
  };
}

const matchedUser = (parent: { phone?: string | null }, _a: unknown, ctx: GraphQLContext) => {
  requireRole(ctx, RW);
  return matchedUserForPhone(ctx.req, parent.phone);
};

export const waLeadsResolvers = {
  WaUserLead: { duncit_user: matchedUser },
  WaContact: { duncit_user: matchedUser },
  Query: withPlainProblems({
    waAccounts: async (_p: unknown, args: { refresh?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LINK_READ);
      return (await waAccounts.list({ refresh: args.refresh === true })).map(toConnection);
    },
    waEngines: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LINK_READ);
      return waEngineOptions();
    },
    waConnection: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      requireRole(ctx, READ);
      return toConnection(await whatsappService.getConnection(args.account_id));
    },
    waStatus: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return toConnection(await waAccounts.refresh(args.account_id));
    },
    waQr: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return whatsappService.qr(args.account_id);
    },
    waLeadStats: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.stats();
    },
    waCommunities: async (_p: unknown, args: { input?: WaQuery }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toPage(await whatsappData.listCommunities(args.input ?? {}), toCommunity);
    },
    waGroups: async (_p: unknown, args: { input?: WaQuery }, ctx: GraphQLContext) => {
      requireRole(ctx, READ);
      return toPage(await whatsappData.listGroups(args.input ?? {}), toGroup);
    },
    waContacts: async (_p: unknown, args: { input?: WaQuery }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toPage(await whatsappData.listContacts(args.input ?? {}), toContact);
    },
    waUserLeads: async (_p: unknown, args: { input?: WaQuery }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toPage(await whatsappData.listUserLeads(args.input ?? {}), toUserLead);
    },
    waUserLead: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      const lead = await whatsappData.getUserLead(args.id);
      return lead ? toUserLead(lead) : null;
    },
    waGroupMembers: async (_p: unknown, args: { group_jid: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.groupMembers(args.group_jid);
    },
    waExportUserLeads: async (_p: unknown, args: { search?: string | null; query?: WaQuery | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      const leads = await whatsappData.allUserLeads(args.query ?? { search: args.search ?? null });
      return buildLeadsWorkbook(leads as any);
    },
    waExtraction: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toExtraction(await whatsappData.extractionStatus());
    },
  }),
  Mutation: withPlainProblems({
    waSaveConfig: async (_p: unknown, args: { input: WaConfigInput }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toConnection(await whatsappService.saveConfig(args.input ?? {}, { verify: true }));
    },
    waGenerateApiKey: async (
      _p: unknown,
      args: { base_url?: string | null; master_key?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, RW);
      const { connection } = await whatsappService.generateApiKey(args);
      return { api_key: MASKED_KEY, connection: toConnection(connection) };
    },
    waAddAccount: async (_p: unknown, args: { engine?: string | null }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, LINK);
      return toConnection(await waAccounts.add(await actor(user), args.engine));
    },
    waConnect: async (_p: unknown, args: AccountArg & { restart?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return toConnection(await whatsappService.connect({ restart: args.restart === true, account: args.account_id }));
    },
    waPairingCode: async (_p: unknown, args: AccountArg & { phone: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return waAccounts.pairingCode(args.account_id, args.phone);
    },
    waDisconnect: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return toConnection(await whatsappService.disconnect(args.account_id));
    },
    waLogout: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      return toConnection(await waAccounts.logout(args.account_id, await actor(user)));
    },
    waCancelLinking: async (_p: unknown, args: AccountArg, ctx: GraphQLContext) => {
      requireRole(ctx, LINK);
      return waAccounts.cancelLinking(args.account_id);
    },
    waRefresh: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toSyncResult(await whatsappData.sync());
    },
    waStartExtraction: async (
      _p: unknown,
      args: { input?: (AccountArg & { read_messages?: boolean | null }) | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, RW);
      const { input } = args;
      return toExtraction(await whatsappData.startExtraction({ readMessages: input?.read_messages === true, account: input?.account_id }));
    },
    waCancelExtraction: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toExtraction(await whatsappData.cancelExtraction());
    },
    waCleanData: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.clean();
    },
    waCreateUserLead: async (
      _p: unknown,
      args: { input: { phone: string; name?: string; source_account?: string } },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, RW);
      const lead = await whatsappData.createLead(args.input);
      if (!lead) throw new Error('The lead could not be saved.');
      return toUserLead(lead);
    },
    waUpdateUserLead: async (
      _p: unknown,
      args: { id: string; input: LeadEdit },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, RW);
      const lead = await whatsappData.updateLead(args.id, args.input, (await actor(user)).name);
      return lead ? toUserLead(lead) : null;
    },
    waDeleteUserLead: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.deleteLead(args.id);
    },
    waDeleteUserLeads: async (_p: unknown, args: { ids: string[] }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.deleteLeads(args.ids ?? []);
    },
    waDeleteSelectedUserLeads: async (_p: unknown, args: { selection: WaSelection; expected: number }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappData.deleteSelectedLeads(args.selection, args.expected);
    },
    waImportUserLeads: async (_p: unknown, args: { file_base64: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      const rows = parseLeadsWorkbook(args.file_base64);
      return whatsappData.importLeads(rows);
    },
  }),
};
