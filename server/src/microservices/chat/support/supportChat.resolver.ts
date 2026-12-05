import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireAuth, requireRole, hasRole } from '@middleware/rbac';
import { supportChatService } from './supportChat.service';
import type { TranscriptFormat } from '@modules/support/transcript';
import { listMyUnifiedSupportTickets } from './unifiedTickets.service';
import { userService } from '@modules/access/user/user.service';
import { supportCreateUserSchema } from '@modules/access/auth/auth.validator';
import { validate } from '@utils/validate';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';

const SUPPORT_ROLES = ['SUPER_ADMIN', 'SUPPORT_MANAGER', 'SUPPORT_USER'];

export const supportChatResolvers = {
  Query: {
    supportChatSessions: (
      _p: unknown,
      args: {
        status?: any;
        search?: string;
        page?: number;
        page_size?: number;
        sort_by?: string;
        sort_dir?: string;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, SUPPORT_ROLES);
      return supportChatService.listSessions({
        status: args.status,
        search: args.search,
        page: args.page,
        page_size: args.page_size,
        sort_by: args.sort_by,
        sort_dir: args.sort_dir,
      });
    },
    supportChatMessages: async (
      _p: unknown,
      args: { session_id: string; limit?: number; before?: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      const ok = await supportChatService.canAccessSession(args.session_id, user.id, isAgent);
      if (!ok) return [];
      return supportChatService.listMessages(args.session_id, args.limit, args.before);
    },
    mySupportChat: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return supportChatService.getMine(user.id);
    },
    myUnifiedSupportTickets: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return listMyUnifiedSupportTickets(user.id);
    },
    supportChatTranscript: async (
      _p: unknown,
      args: { session_id: string; format?: TranscriptFormat },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      const ok = await supportChatService.canAccessSession(args.session_id, user.id, isAgent);
      if (!ok) throw new GraphQLError('Chat session not found', { extensions: { code: 'NOT_FOUND' } });
      return supportChatService.transcript(args.session_id, args.format ?? 'TXT');
    },
  },
  Mutation: {
    startSupportChat: async (_p: unknown, args: { text?: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.LIVE_CHAT, hasRole(user, SUPPORT_ROLES));
      return supportChatService.start(user.id, args.text);
    },
    sendSupportChatMessage: async (
      _p: unknown,
      args: { session_id: string; text?: string; attachments?: string[] },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      // Staff keep answering open chats after the feature is switched off.
      await assertFeatureEnabled(SUPPORT_FLAG.LIVE_CHAT, isAgent);
      return supportChatService.sendMessage(user.id, isAgent, {
        sessionId: args.session_id,
        text: args.text,
        attachments: args.attachments,
      });
    },
    closeSupportChat: (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, SUPPORT_ROLES);
      return supportChatService.close(args.session_id);
    },
    resolveSupportChat: async (
      _p: unknown,
      args: { session_id: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      const ok = await supportChatService.canAccessSession(args.session_id, user.id, isAgent);
      if (!ok) throw new GraphQLError('Chat session not found', { extensions: { code: 'NOT_FOUND' } });
      return supportChatService.resolve(args.session_id, isAgent ? 'support' : 'the user');
    },
    reopenSupportChat: async (
      _p: unknown,
      args: { session_id: string; reason?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_REOPEN, isAgent);
      const ok = await supportChatService.canAccessSession(args.session_id, user.id, isAgent);
      if (!ok) throw new GraphQLError('Chat session not found', { extensions: { code: 'NOT_FOUND' } });
      return supportChatService.reopen(args.session_id, isAgent ? 'support' : 'the user', isAgent, args.reason ?? null);
    },
    submitSupportChatFeedback: async (
      _p: unknown,
      args: { session_id: string; rating: number; comment?: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      await assertFeatureEnabled(SUPPORT_FLAG.TICKET_RATING);
      return supportChatService.submitFeedback(args.session_id, user.id, {
        rating: args.rating,
        comment: args.comment,
      });
    },
    emailSupportChatTranscript: async (
      _p: unknown,
      args: { session_id: string; email: string; format?: TranscriptFormat },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      const ok = await supportChatService.canAccessSession(args.session_id, user.id, isAgent);
      if (!ok) throw new GraphQLError('Chat session not found', { extensions: { code: 'NOT_FOUND' } });
      return supportChatService.emailTranscript(args.session_id, args.email, args.format ?? 'DOCX');
    },
    markSupportChatRead: (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const isAgent = hasRole(user, SUPPORT_ROLES);
      return supportChatService.markRead(args.session_id, isAgent);
    },
    claimSupportChat: (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, SUPPORT_ROLES);
      return supportChatService.claim(args.session_id, user.id);
    },
    supportCreateUser: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const agent = requireRole(ctx, SUPPORT_ROLES);
      // Its own rules, not the public signup's: the dialog has no WhatsApp code
      // or birthday to give. The agent gets the created profile, never a session.
      const data = await validate(supportCreateUserSchema, {
        first_name: args.input.first_name,
        last_name: args.input.last_name || undefined,
        email: args.input.email,
        phone_number: args.input.phone_number || undefined,
        phone_extension: args.input.phone_extension || undefined,
        password: args.input.password,
      });
      return userService.createForSupport(data, agent.id);
    },
  },
};
