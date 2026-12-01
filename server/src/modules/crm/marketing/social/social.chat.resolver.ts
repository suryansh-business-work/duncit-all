import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { assertScope, requireRole } from '@middleware/rbac';
import { userService } from '@modules/access/user/user.service';
import type { TableQueryInput } from '@utils/table-query';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { conversationThread } from './social.conversations';
import { assertFilled } from './social.chat.blanks';
import { chatChannels } from './social.chat.channels';
import type { ChatContent } from './social.chat.content';
import { exportChats, type ChatExportInput } from './social.chat.export';
import { messageLinkClicks } from './social.chat.clicks';
import { messageLinkInsights } from './social.chat.links';
import { chatHistory, chatHistoryThread, type ChatSubject } from './social.chat.match';
import { socialAutomationMutations, socialAutomationQueries, socialAutomationTypes } from './social.automation.resolver';
import { scoreChat } from './social.chat.score';
import { chatSummaries, summarizeChats, type ChatSummaryInput } from './social.chat.summary';
import { deleteSentMessage, sendChatMessage } from './social.dm.send';
import type { SocialPlatform } from './social.types';

/**
 * Marketing → Direct Messages, and the Chats tabs. Everyone who works the DMs
 * works these; taking every chat out as a file, or deleting a message, is for
 * those who run the team. A Chats tab is read by whoever may read the record
 * it is on: the CRM team a lead, an admin a user in their own city or zone.
 * Every check is here, on the server.
 */
const DM_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];
const MANAGE_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER'];
/** The roles that open a user's page (user.resolver.ts). */
const USER_PAGE_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER'];

type Ctx = GraphQLContext;

async function assertMayRead(ctx: Ctx, subject: ChatSubject, id: string): Promise<void> {
  if (subject !== 'USER') {
    requireRole(ctx, [...CRM_RW]);
    return;
  }
  requireRole(ctx, USER_PAGE_ROLES);
  const target = await userService.getById(id);
  if (!target) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  // The same place check the user page makes: a tab never shows what the page would refuse.
  assertScope(ctx, { city: target.city, zone: target.zone });
}

export const socialChatResolvers = {
  ...socialAutomationTypes,
  Query: {
    ...socialAutomationQueries,
    socialChatChannels: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return chatChannels();
    },
    socialChatLinkInsights: (_p: unknown, args: { message_id: string }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return messageLinkInsights(args.message_id);
    },
    socialChatLinkClicks: (_p: unknown, args: { message_id: string; link_id: string; query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return messageLinkClicks(args.message_id, args.link_id, args.query);
    },
    socialChatSummaries: (_p: unknown, args: { platform?: SocialPlatform | null; conversation_id?: string | null; limit?: number | null }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      return chatSummaries(args);
    },
    socialChatHistory: async (_p: unknown, args: { subject: ChatSubject; id: string }, ctx: Ctx) => {
      await assertMayRead(ctx, args.subject, args.id);
      return chatHistory(args.subject, args.id);
    },
    socialChatHistoryThread: async (_p: unknown, args: { subject: ChatSubject; id: string; conversation_id: string }, ctx: Ctx) => {
      await assertMayRead(ctx, args.subject, args.id);
      return chatHistoryThread(args.subject, args.id, args.conversation_id);
    },
  },
  Mutation: {
    ...socialAutomationMutations,
    sendSocialChatMessage: async (_p: unknown, args: { input: ChatContent & { conversation_id: string; allow_placeholders?: boolean | null } }, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      const { conversation_id: id, allow_placeholders: allowed, ...content } = args.input;
      assertFilled(content.text, allowed);
      await sendChatMessage(id, content, { user });
      return conversationThread(id);
    },
    deleteSocialMessage: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGE_ROLES);
      return conversationThread(await deleteSentMessage(args.id, user));
    },
    scoreSocialConversation: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, DM_ROLES);
      await scoreChat(args.id);
      return conversationThread(args.id);
    },
    createSocialChatSummary: (_p: unknown, args: { input: ChatSummaryInput }, ctx: Ctx) => {
      const user = requireRole(ctx, DM_ROLES);
      return summarizeChats(args.input, user);
    },
    exportSocialChats: (_p: unknown, args: { input: ChatExportInput }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGE_ROLES);
      return exportChats(args.input, user);
    },
  },
};
