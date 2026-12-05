import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { assertFilled, blanksIn } from './social.chat.blanks';
import { socialWebhookUrl } from './social.credentials';
import { conversationThread, createLeadFromConversation, socialConversations } from './social.conversations';
import { inboxComment } from './social.inbox';
import { sendDirectMessage } from './social.dm.send';
import { startDirectMessage, type NewDirectMessage } from './social.dm.start';
import { loadSocialSettings, saveSocialSettings, type SocialSettings } from './social.settings';
import { ownerNamesOf } from '../userNames';
import { detectLanguage } from './social.reply.language';
import type { SocialInboxStatus, SocialInboxView, SocialPlatform } from './social.types';

/**
 * The Inbox's DMs and Social Settings. Everyone who works the comment Inbox
 * works DMs; changing Settings is for those who run the team (the same split
 * as Integrations). Every check is here, on the server.
 */
export const DM_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];
export const SETTINGS_MANAGE_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

type Ctx = GraphQLContext;

export const socialConversationQueries = {
  socialConversationsTable: (_p: unknown, args: { query?: TableQueryInput | null; view?: SocialInboxView | null }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return socialConversations.table(args.query, args.view, user.id);
  },
  socialConversation: (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return conversationThread(args.id);
  },
  socialDmSummary: (_p: unknown, _a: unknown, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return socialConversations.summary(user.id);
  },
  socialInboxComment: (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return inboxComment(args.id);
  },
  socialSettings: (_p: unknown, _a: unknown, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return loadSocialSettings();
  },
  socialWebhookUrl: (_p: unknown, _a: unknown, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return socialWebhookUrl();
  },
};

export const socialConversationMutations = {
  sendSocialMessage: async (_p: unknown, args: { id: string; text: string; allow_placeholders?: boolean | null }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    assertFilled(args.text, args.allow_placeholders);
    await sendDirectMessage(args.id, args.text, { user });
    return conversationThread(args.id);
  },
  /** A message to a person by ID or @username — only one who wrote first, inside Meta's window (social.dm.start.ts). */
  sendNewSocialMessage: async (_p: unknown, args: { input: NewDirectMessage & { allow_placeholders?: boolean | null } }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    assertFilled(args.input.text, args.input.allow_placeholders);
    const id = await startDirectMessage(args.input, { user });
    return conversationThread(id);
  },
  assignSocialConversation: (_p: unknown, args: { id: string; user_id?: string | null }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return socialConversations.assign(args.id, args.user_id, user.id);
  },
  setSocialConversationStatus: (_p: unknown, args: { id: string; status: SocialInboxStatus }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return socialConversations.setStatus(args.id, args.status, user.id);
  },
  markSocialConversationRead: (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, DM_ROLES);
    return socialConversations.markRead(args.id);
  },
  markSocialConversationsRead: (_p: unknown, args: { platform: SocialPlatform }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return socialConversations.markAllRead(args.platform, user.id);
  },
  createLeadFromSocialConversation: (_p: unknown, args: { id: string }, ctx: Ctx) => {
    const user = requireRole(ctx, DM_ROLES);
    return createLeadFromConversation(args.id, user);
  },
  updateSocialSettings: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
    const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
    return saveSocialSettings(args.input, user.id);
  },
};

/** Field resolvers of the types these operations return. */
export const socialConversationTypes = {
  SocialReplySuggestion: { placeholders: ({ text }: { text: string }) => blanksIn(text) },
  SocialConversationThread: {
    detected_language: (thread: { messages: readonly { direction: string; text: string }[] }) =>
      detectLanguage(thread.messages.filter((message) => message.direction === 'IN').map((message) => message.text)),
  },
  SocialSettings: {
    default_assignee_name: async (settings: SocialSettings) => {
      if (!settings.default_assignee_user_id) return null;
      const names = await ownerNamesOf([{ owner_user_id: settings.default_assignee_user_id }]);
      return names.get(settings.default_assignee_user_id) ?? null;
    },
  },
};
