import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { listMentions } from './social.mentions';
import { searchHashtag, type HashtagSearchInput } from './social.hashtags';
import type { TableQueryInput } from '@utils/table-query';
import { autoReplyMutations, autoReplyQueries } from './social.autoReply.resolver';
import { manualTaskMutations, manualTaskQueries } from './social.manualTask.resolver';
import { commentAutomationStats } from './social.comment.automation';
import { deleteComment } from './social.comment.remove';
import { loadCommentSettings, saveCommentSettings, type CommentSettings } from './social.comment.settings';
import { SETTINGS_MANAGE_ROLES, socialConversationMutations, socialConversationQueries, socialConversationTypes } from './social.conversation.resolver';
import { socialInbox, type SocialInboxChannel } from './social.inbox';
import { inboxItemsTable } from './social.inbox.items';
import { suggestDirectMessage, suggestReply } from './social.inbox.ai';
import { assertFilled } from './social.chat.blanks';
import { replyCapabilities, replyToComment } from './social.replies';
import { socialWebhookMutations, socialWebhookQueries } from './social.webhook.resolver';
import type { SocialInboxStatus, SocialInboxView } from './social.types';

/** Everyone who works the social comments reads and works the Inbox — the same gate as the Monitoring tab. */
const INBOX_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];
/** Taking a comment down cannot be undone, so it is a manager's, not an editor's. */
const COMMENT_DELETE_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];

type Ctx = GraphQLContext;

export const socialInboxResolvers = {
  ...socialConversationTypes,
  SocialCommentSettings: {
    enabled_at: (settings: CommentSettings) => settings.enabled_at?.toISOString() ?? null,
    stats: () => commentAutomationStats(),
  },
  Query: {
    socialInboxTable: (
      _p: unknown,
      args: { query?: TableQueryInput | null; view?: SocialInboxView | null; channel?: SocialInboxChannel | null },
      ctx: Ctx
    ) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return socialInbox.table(args.query, args.view, user.id, args.channel);
    },
    socialInboxItemsTable: (_p: unknown, args: { query?: TableQueryInput | null; view?: SocialInboxView | null }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return inboxItemsTable(args.query, args.view, user.id);
    },
    socialInboxSummary: (_p: unknown, _a: unknown, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return socialInbox.summary(user.id);
    },
    socialReplyCapabilities: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, INBOX_ROLES);
      return replyCapabilities();
    },
    socialCommentSettings: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, INBOX_ROLES);
      return loadCommentSettings();
    },
    socialMentions: (_p: unknown, args: { account_id?: string | null; limit?: number | null }, ctx: Ctx) => {
      requireRole(ctx, INBOX_ROLES);
      return listMentions(args.account_id, args.limit);
    },
    socialHashtagSearch: (_p: unknown, args: HashtagSearchInput, ctx: Ctx) => {
      requireRole(ctx, INBOX_ROLES);
      return searchHashtag(args);
    },
    // Direct messages and Social Settings (social.conversation.resolver.ts).
    ...socialConversationQueries,
    ...autoReplyQueries,
    ...manualTaskQueries,
    // Meta webhook deliveries and registration (social.webhook.resolver.ts).
    ...socialWebhookQueries,
  },
  Mutation: {
    assignSocialComment: (_p: unknown, args: { id: string; user_id?: string | null }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return socialInbox.assign(args.id, args.user_id, user.id);
    },
    setSocialCommentStatus: (_p: unknown, args: { id: string; status: SocialInboxStatus }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return socialInbox.setStatus(args.id, args.status, user.id);
    },
    suggestSocialReply: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return suggestReply(args.id, user);
    },
    replyToSocialComment: (_p: unknown, args: { id: string; text: string; allow_placeholders?: boolean | null }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      assertFilled(args.text, args.allow_placeholders);
      return replyToComment(args.id, args.text, user);
    },
    deleteSocialComment: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, COMMENT_DELETE_ROLES);
      return deleteComment(args.id, user);
    },
    updateSocialCommentSettings: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, SETTINGS_MANAGE_ROLES);
      return saveCommentSettings(args.input, user.id);
    },
    suggestSocialMessage: (_p: unknown, args: { id: string; options?: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, INBOX_ROLES);
      return suggestDirectMessage(args.id, user, args.options);
    },
    ...socialConversationMutations,
    ...autoReplyMutations,
    ...manualTaskMutations,
    ...socialWebhookMutations,
  },
};
