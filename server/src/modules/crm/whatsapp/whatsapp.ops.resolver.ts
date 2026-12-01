import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { AuthUser, GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { UserModel } from '@modules/access/user/user.model';
import { whatsappData } from './whatsapp.data';
import { resolveHiddenNumbers } from './whatsapp.extract';
import { waLeads, type AddContactsInput, type BulkUpdateInput, type ListInput } from './whatsapp.leads';
import { waMessages, type SendInput, type Sender } from './whatsapp.messages';
import { waBroadcasts, type BroadcastInput } from './whatsapp.broadcast';
import { waSafety } from './whatsapp.safety';
import { waAi, type AiMessageInput } from './whatsapp.ai';
import { waLogs } from './whatsapp.logs';
import { withPlainProblems } from './whatsapp.problems';
import { toContact, toUserLead } from './whatsapp.map';
import type { WaQuery, WaSelection } from './whatsapp.filters';

const RW = [...CRM_RW];

type Ctx = GraphQLContext;
type IdArg = { id: string };
type InputArg<T> = { input: T };

/** Who is acting, named for the history a person reads later. */
export async function actor(user: AuthUser): Promise<Sender & { id: string }> {
  const doc = await UserModel.findById(user.id).select('profile.first_name profile.last_name').lean();
  const name = [doc?.profile?.first_name, doc?.profile?.last_name].filter(Boolean).join(' ').trim();
  return { id: user.id, name: name || user.email || '' };
}

/** Every operation is the CRM's own: the same roles as the portal, checked before anything runs. */
const allow = (ctx: Ctx): AuthUser => requireRole(ctx, RW);

export const waLeadOpsResolvers = {
  Query: withPlainProblems({
    waLeadFacets: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waLeads.leadFacets();
    },
    waContactFacets: async (_p: unknown, args: { account?: string | null }, ctx: Ctx) => {
      allow(ctx);
      return waLeads.contactFacets(args.account);
    },
    waContact: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      const doc = await whatsappData.getContact(args.id);
      return doc ? toContact(doc) : null;
    },
    waLeadLists: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waLeads.lists();
    },
    waCountLeads: async (_p: unknown, args: { query?: WaQuery | null }, ctx: Ctx) => {
      allow(ctx);
      return waLeads.count(args.query);
    },
    waMessages: async (
      _p: unknown,
      args: { phone: string; scope?: string | null; page?: number | null; page_size?: number | null },
      ctx: Ctx
    ) => {
      allow(ctx);
      return waMessages.list(args.phone, args.scope, args.page, args.page_size);
    },
    waMessageMedia: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      return waMessages.media(args.id);
    },
    waProfilePicture: async (_p: unknown, args: { phone: string }, ctx: Ctx) => {
      allow(ctx);
      return waMessages.profilePicture(args.phone);
    },
    waBroadcasts: async (_p: unknown, args: { input?: WaQuery | null }, ctx: Ctx) => {
      allow(ctx);
      return waBroadcasts.list(args.input);
    },
    waBroadcast: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      return waBroadcasts.get(args.id);
    },
    waBroadcastRecipients: async (_p: unknown, args: IdArg & { input?: WaQuery | null }, ctx: Ctx) => {
      allow(ctx);
      return waBroadcasts.recipients(args.id, args.input);
    },
    waPreviewBroadcast: async (
      _p: unknown,
      args: { selection: WaSelection; text?: string | null; account_id?: string | null },
      ctx: Ctx
    ) => {
      allow(ctx);
      return waBroadcasts.preview(args.selection, args.text ?? '', args.account_id);
    },
    waSafety: async (_p: unknown, args: { account_id?: string | null }, ctx: Ctx) => {
      allow(ctx);
      return waSafety.get(args.account_id);
    },
    waAiJob: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waAi.job();
    },
    waGatewayLogs: async (_p: unknown, args: { input?: WaQuery | null }, ctx: Ctx) => {
      allow(ctx);
      return waLogs.list(args.input);
    },
    waLogSummary: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waLogs.summary();
    },
  }),
  Mutation: withPlainProblems({
    waAddContactsToLeads: async (_p: unknown, args: InputArg<AddContactsInput>, ctx: Ctx) => {
      allow(ctx);
      return waLeads.addContacts(args.input);
    },
    waSyncGroupMembers: async (_p: unknown, args: { group_jid: string }, ctx: Ctx) => {
      allow(ctx);
      return whatsappData.syncGroup(args.group_jid);
    },
    waResolveHiddenNumbers: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return resolveHiddenNumbers();
    },
    waSaveLeadList: async (_p: unknown, args: { id?: string | null } & InputArg<ListInput>, ctx: Ctx) => {
      const user = allow(ctx);
      return waLeads.saveList(args.id, args.input, user.id);
    },
    waDeleteLeadList: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      return waLeads.deleteList(args.id);
    },
    waBulkUpdateLeads: async (_p: unknown, args: InputArg<BulkUpdateInput>, ctx: Ctx) => {
      const user = allow(ctx);
      return waLeads.bulkUpdate(args.input, (await actor(user)).name);
    },
    waSyncMessages: async (_p: unknown, args: { phone: string }, ctx: Ctx) => {
      allow(ctx);
      return waMessages.sync(args.phone);
    },
    waSendMessage: async (_p: unknown, args: InputArg<SendInput>, ctx: Ctx) => {
      const user = allow(ctx);
      return waMessages.send(args.input, await actor(user));
    },
    waCheckNumber: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      const lead = await waMessages.checkNumber(args.id);
      return lead ? toUserLead(lead) : null;
    },
    waCreateBroadcast: async (_p: unknown, args: InputArg<BroadcastInput>, ctx: Ctx) => {
      const user = allow(ctx);
      return waBroadcasts.create(args.input, await actor(user));
    },
    waSetBroadcastStatus: async (_p: unknown, args: IdArg & { action: string }, ctx: Ctx) => {
      allow(ctx);
      return waBroadcasts.setStatus(args.id, args.action);
    },
    waPauseAllBroadcasts: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waBroadcasts.pauseAll();
    },
    waSaveSafety: async (_p: unknown, args: InputArg<unknown>, ctx: Ctx) => {
      allow(ctx);
      return waSafety.save(args.input);
    },
    waStartAiTagging: async (_p: unknown, args: InputArg<{ mode: string; selection?: WaSelection | null }>, ctx: Ctx) => {
      const user = allow(ctx);
      return waAi.startTagging(args.input.mode, args.input.selection, user.id);
    },
    waCancelAiTagging: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waAi.cancelTagging();
    },
    waAiFilter: async (_p: unknown, args: { prompt: string }, ctx: Ctx) => {
      allow(ctx);
      return waAi.filter(args.prompt);
    },
    waAiSuggestLists: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      allow(ctx);
      return waAi.suggestLists();
    },
    waAiWriteMessage: async (_p: unknown, args: InputArg<AiMessageInput>, ctx: Ctx) => {
      allow(ctx);
      return waAi.writeMessage(args.input);
    },
    waAiLeadInsight: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      return waAi.insight(args.id);
    },
    waExplainGatewayLog: async (_p: unknown, args: IdArg, ctx: Ctx) => {
      allow(ctx);
      return waAi.explainLog(args.id);
    },
    waResolveGatewayLogs: async (_p: unknown, args: { ids: string[]; note?: string | null }, ctx: Ctx) => {
      const user = allow(ctx);
      return waLogs.resolve(args.ids, args.note, await actor(user));
    },
  }),
};
