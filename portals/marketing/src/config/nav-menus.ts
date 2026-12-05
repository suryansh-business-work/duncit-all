import type { NavMenuAction } from '@duncit/shell';
import { dmPath } from '../lib/routes';
import { CHANNEL_PATH, ONLY_DELETED_PARAM, type SocialChannel } from '../pages/campaigns/channels';
import type { SocialChatNavChannel } from '../pages/direct-messages/queries';

type ChatPlatform = SocialChatNavChannel['platform'];

/** What the sidebar's three-dot menus do beyond opening a page. Left out, they only open the filtered list. */
export interface NavMenuHandlers {
  markChatsRead: (platform: ChatPlatform) => void;
  markDeletedSeen: (channel: SocialChannel) => void;
}

/** Every label is the shared catalogue's key, as in the rest of the sidebar. */
const action = (key: string, labelKey: string, icon: string, does: Pick<NavMenuAction, 'to' | 'onSelect'>): NavMenuAction => ({ key, label: labelKey, labelKey, icon, ...does });

/** A network's unread chats: shown on their own in its chat list, or all marked read. */
export const chatMenu = (platform: ChatPlatform, handlers?: NavMenuHandlers): NavMenuAction[] => [
  action('unread', 'marketing.chats.navShowUnread', 'filterList', { to: `${dmPath(platform)}?list=unread` }),
  ...(handlers ? [action('read', 'marketing.chats.navMarkAllRead', 'markEmailRead', { onSelect: () => handlers.markChatsRead(platform) })] : []),
];

/** A network's campaigns with posts deleted there: listed on their own, or all marked seen. */
export const deletedMenu = (channel: SocialChannel, handlers?: NavMenuHandlers): NavMenuAction[] => [
  action('deleted', 'marketing.campaigns.social.deleted.navShow', 'filterList', { to: `${CHANNEL_PATH[channel]}?${ONLY_DELETED_PARAM}=1` }),
  ...(handlers ? [action('seen', 'marketing.campaigns.social.deleted.navMarkSeen', 'doneAll', { onSelect: () => handlers.markDeletedSeen(channel) })] : []),
];
