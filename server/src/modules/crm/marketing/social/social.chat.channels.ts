import { GraphQLError } from 'graphql';
import { isTrustedMediaUrl } from '@utils/url';
import { extensionOf } from '@modules/platform/upload/mediaKind';
import { SocialConversationModel } from './social.conversation.model';
import { SocialAccountModel } from './social.model';
import { SOCIAL_PLATFORMS, type SocialChatAttachmentKind, type SocialPlatform } from './social.types';
import { DM_LIMIT, isWindowed, missingDmPermission } from './social.window';

/**
 * What each network's API lets a chat here do, and whether any connected
 * account may do it now. The one place a capability is written down: the
 * server checks every send against it and the Direct Messages pages show it,
 * so a network that gains (or loses) something changes here alone.
 *
 * - Instagram and Messenger (Send API) take one file a message and never let a
 *   business edit or unsend a message it sent.
 * - X (API v2) takes pictures, GIFs and videos, and deletes the account's own
 *   copy of a message; it cannot edit one either.
 * - Threads, YouTube and LinkedIn give this integration no direct messages.
 */
const MB = 1024 * 1024;

export interface AttachmentRule {
  kind: SocialChatAttachmentKind;
  extensions: readonly string[];
  max_bytes: number;
}

interface ChannelRule {
  attachments: readonly AttachmentRule[];
  can_delete: boolean;
}

const VIDEO = ['mp4', 'ogg', 'avi', 'mov', 'webm'];
const AUDIO = ['aac', 'm4a', 'wav', 'mp4', 'mp3'];

export const CHAT_CHANNELS: Readonly<Partial<Record<SocialPlatform, ChannelRule>>> = {
  INSTAGRAM: {
    attachments: [
      { kind: 'IMAGE', extensions: ['png', 'jpg', 'jpeg'], max_bytes: 8 * MB },
      { kind: 'VIDEO', extensions: VIDEO, max_bytes: 25 * MB },
      { kind: 'AUDIO', extensions: AUDIO, max_bytes: 25 * MB },
      { kind: 'FILE', extensions: ['pdf'], max_bytes: 25 * MB },
    ],
    can_delete: false,
  },
  FACEBOOK: {
    attachments: [
      { kind: 'IMAGE', extensions: ['png', 'jpg', 'jpeg', 'gif'], max_bytes: 8 * MB },
      { kind: 'VIDEO', extensions: VIDEO, max_bytes: 25 * MB },
      { kind: 'AUDIO', extensions: AUDIO, max_bytes: 25 * MB },
      { kind: 'FILE', extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'zip'], max_bytes: 25 * MB },
    ],
    can_delete: false,
  },
  X: {
    attachments: [
      { kind: 'IMAGE', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'], max_bytes: 5 * MB },
      { kind: 'VIDEO', extensions: ['mp4', 'mov'], max_bytes: 20 * MB },
    ],
    can_delete: true,
  },
};

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** A file this network takes, from our own media store, refused with what to send instead. Nothing else is ever handed to a network. */
export function checkAttachment(platform: SocialPlatform, attachment: { kind: SocialChatAttachmentKind; url: string }): void {
  const rule = CHAT_CHANNELS[platform]?.attachments.find((one) => one.kind === attachment.kind);
  if (!rule) bad(`${platform} does not take this kind of file in a direct message.`);
  if (!isTrustedMediaUrl(attachment.url)) bad('Upload the file here first: only files from the Duncit media store are sent.');
  const extension = extensionOf(new URL(attachment.url).pathname);
  if (!rule.extensions.includes(extension)) bad(`${platform} takes ${rule.extensions.join(', ')} here, not ${extension || 'a file without an extension'}.`);
}

/** Whether this message of ours can be deleted on its network. */
export function canDeleteMessage(
  platform: SocialPlatform,
  message: { direction: string; status: string; external_id?: string | null; deleted_at?: Date | null }
): boolean {
  if (!CHAT_CHANNELS[platform]?.can_delete) return false;
  return message.direction === 'OUT' && message.status === 'SENT' && Boolean(message.external_id) && !message.deleted_at;
}

interface ChannelAccount {
  _id: unknown;
  platform: SocialPlatform;
  name: string;
  handle: string;
  avatar_url: string;
  status: string;
  scopes?: string[] | null;
}

function pubAccount(account: ChannelAccount) {
  const missing = missingDmPermission(account);
  return {
    id: String(account._id),
    name: account.name || account.handle,
    handle: account.handle,
    avatar_url: account.avatar_url,
    status: account.status,
    missing_permission: missing,
    ready: account.status !== 'EXPIRED' && missing === null,
  };
}

interface ChatCounts {
  unread: number;
  open: number;
}

/** Unread and open chats per network, for the pages and the sidebar's counts. */
async function chatCounts(): Promise<Map<string, ChatCounts>> {
  const rows = await SocialConversationModel.aggregate<ChatCounts & { _id: string }>([
    {
      $group: {
        _id: '$platform',
        unread: { $sum: { $cond: [{ $gt: ['$unread_count', 0] }, 1, 0] } },
        open: { $sum: { $cond: [{ $eq: ['$status', 'OPEN'] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((row) => [row._id, { unread: row.unread, open: row.open }]));
}

function channelOf(platform: SocialPlatform, accounts: readonly ChannelAccount[], counts: ChatCounts) {
  const rule: ChannelRule = CHAT_CHANNELS[platform] ?? { attachments: [], can_delete: false };
  const supported = platform in CHAT_CHANNELS;
  const own = accounts.filter((account) => account.platform === platform).map((account) => pubAccount(account));
  return {
    platform,
    supported,
    enabled: supported && own.some((account) => account.ready),
    accounts: own,
    ...counts,
    max_length: DM_LIMIT[platform] ?? 0,
    attachments: rule.attachments.map((one) => ({ ...one, extensions: [...one.extensions] })),
    can_delete: rule.can_delete,
    // No network's API lets a business edit a message it already sent.
    can_edit: false,
    windowed: isWindowed(platform),
  };
}

/**
 * Every network, in the order the portal lists them: whether its API has DMs
 * at all, whether an account is connected and allowed to use them, and what a
 * chat there can carry. A chat opens only where `enabled` is true.
 */
export async function chatChannels() {
  const [accounts, counts] = await Promise.all([
    SocialAccountModel.find({}).select('platform name handle avatar_url status scopes').sort({ name: 1 }).lean<ChannelAccount[]>(),
    chatCounts(),
  ]);
  return SOCIAL_PLATFORMS.map((platform) => channelOf(platform, accounts, counts.get(platform) ?? { unread: 0, open: 0 }));
}
