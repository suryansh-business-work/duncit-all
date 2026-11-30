import { whatsappService, type WaConfigInput } from './whatsapp.service';
import { whatsappData } from './whatsapp.data';
import { buildLeadsWorkbook, parseLeadsWorkbook } from './whatsapp.excel';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { WaConnectionDoc } from './whatsapp.model';
import type { WaQuery, WaSelection } from './whatsapp.filters';
import type { LeadEdit } from './whatsapp.leads';
import { toCommunity, toContact, toExtraction, toGroup, toUserLead } from './whatsapp.map';
import { matchedUserForPhone } from './whatsapp.users';
import { actor } from './whatsapp.ops.resolver';

const RW = [...CRM_RW];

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

/** Public-safe view of the connection — never leak the raw API key. */
function toConnection(conn: WaConnectionDoc) {
  return {
    base_url: conn.base_url ?? '',
    session_id: conn.session_id ?? 'duncit-crm',
    has_api_key: !!conn.api_key,
    status: conn.status ?? 'DISCONNECTED',
    phone: conn.phone ?? null,
    last_error: conn.last_error ?? null,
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
  Query: {
    waConnection: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toConnection(await whatsappService.getConnection());
    },
    waStatus: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toConnection(await whatsappService.refreshStatus());
    },
    waQr: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return whatsappService.qr();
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
      requireRole(ctx, RW);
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
  },
  Mutation: {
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
      const { connection, api_key } = await whatsappService.generateApiKey(args);
      return { api_key, connection: toConnection(connection) };
    },
    waConnect: async (_p: unknown, args: { restart?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toConnection(await whatsappService.connect({ restart: args.restart === true }));
    },
    waDisconnect: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toConnection(await whatsappService.disconnect());
    },
    waRefresh: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return toSyncResult(await whatsappData.sync());
    },
    waStartExtraction: async (
      _p: unknown,
      args: { input?: { read_messages?: boolean | null } | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, RW);
      return toExtraction(await whatsappData.startExtraction({ readMessages: args.input?.read_messages === true }));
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
  },
};
