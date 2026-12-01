import type { GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';
import { CRM_AUDIENCE_ROLES } from '../crmAudience/crmAudience.access';
import { aiRepliesToday, setAiReply } from './social.aiReply';
import { loadDmAutomation, saveDmAutomation } from './social.automation.settings';
import { leadOptions, mapChat, unmapChat } from './social.chat.leads';
import { refreshProfile } from './social.chat.profile';
import { analyseSentiment } from './social.chat.sentiment';
import { DM_ROLES, SETTINGS_MANAGE_ROLES } from './social.conversation.resolver';
import { conversationThread } from './social.conversations';
import type { SocialChatLeadType } from './social.types';

/**
 * Direct Messages: whose lead a chat is, how the person feels, the AI that
 * answers a chat by itself, and its settings. Everyone who works the DMs reads all of it. Mapping a chat reads and
 * writes CRM leads, so it needs a seat in both. Letting an AI write to people
 * as the brand is for those who run the team; taking it off is for anyone who
 * works the chat. Every check is here, on the server.
 */
/** The DM roles that may also work with CRM leads. */
const MAP_ROLES = DM_ROLES.filter((role) => CRM_AUDIENCE_ROLES.includes(role));

type Ctx = GraphQLContext;

interface MapInput {
  conversation_id: string;
  type: SocialChatLeadType;
  lead_id: string;
  update_social?: boolean | null;
}

interface MappedLead {
  lead_id: string | null;
  name: string;
  image_url: string;
  url: string | null;
}

export const socialAutomationQueries = {
  socialChatLeadOptions: (_p: unknown, args: { conversation_id: string; type?: SocialChatLeadType | null; search?: string | null }, ctx: Ctx) => {
    requireRole(ctx, MAP_ROLES);
    return leadOptions(args.conversation_id, args.type, args.search ?? '');
  },
  socialDmAutomation: (_p: unknown, _a: unknown, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return loadDmAutomation();
  },
};

export const socialAutomationMutations = {
  mapSocialConversation: async (_p: unknown, args: { input: MapInput }, ctx: Ctx) => {
    const user = requireRole(ctx, MAP_ROLES);
    const social = await mapChat({ ...args.input, update_social: args.input.update_social !== false }, user);
    return { thread: await conversationThread(args.input.conversation_id), social };
  },
  unmapSocialConversation: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
    const user = requireRole(ctx, MAP_ROLES);
    await unmapChat(args.id, user);
    return conversationThread(args.id);
  },
  refreshSocialParticipant: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    await refreshProfile(args.id);
    return conversationThread(args.id);
  },
  analyseSocialConversation: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    await analyseSentiment(args.id);
    return conversationThread(args.id);
  },
  setSocialAutoReply: async (_p: unknown, args: { id: string; enabled: boolean; options?: unknown }, ctx: Ctx) => {
    const user = requireRole(ctx, args.enabled ? SETTINGS_MANAGE_ROLES : DM_ROLES);
    await setAiReply(args.id, args.enabled, user, args.options);
    return conversationThread(args.id);
  },
  updateSocialDmAutomation: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
    const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
    return saveDmAutomation(args.input, user.id);
  },
};

/** Field resolvers of the types these operations return. */
export const socialAutomationTypes = {
  SocialConversation: {
    /** Whoever has no CRM seat sees that the chat is mapped and to what kind of lead, not to whom. */
    mapped_lead: ({ mapped_lead: lead }: { mapped_lead?: MappedLead | null }, _a: unknown, ctx: Ctx) => {
      if (!lead) return null;
      return ctx.user && hasRole(ctx.user, CRM_AUDIENCE_ROLES) ? lead : { ...lead, lead_id: null, name: '', image_url: '', url: null };
    },
  },
  SocialConversationThread: {
    ai_replies_today: ({ conversation }: { conversation: { id: string } }) => aiRepliesToday(conversation.id),
  },
};
