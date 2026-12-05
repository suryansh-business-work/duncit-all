import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { useUserData } from '@duncit/user-context';
import { PortalAppShell } from '@duncit/shell';
import { appConfig } from '../config/app-config';
import { buildNav } from '../config/nav';
import { clearToken, hasAppAccess } from '../lib/session';
import { isTabHidden } from '../lib/visibility';
import { mayUseChannel } from '../pages/campaigns/channels';
import { SOCIAL_CAMPAIGN_DELETED, type SocialCampaignDeleted } from '../pages/campaigns/social/queries';
import { SOCIAL_CHAT_NAV, type SocialChatNavChannel } from '../pages/direct-messages/queries';
import AlertBell from './alerts/AlertBell';
import { useNavMenuHandlers } from './useNavMenuHandlers';

/** How often the sidebar reads which chats can be opened, what waits in them, and which posts were taken down. */
const NAV_POLL_MS = 60_000;

/**
 * The shared console chrome, with one thing of this portal's own: the sidebar
 * is built for the signed-in person's roles and for the networks whose chats
 * can be opened, so what they cannot act on is not shown at all. Everything else — the session gate, sign-out, the
 * header, sidebar and breadcrumbs — is the shell's PortalAppShell.
 */
export default function AppShell({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useUserData();
  const roles = user?.roles;
  // Only for the sidebar: while it loads, or when it fails, the chats' own pages are still a press away on All networks.
  const { data } = useQuery<{ socialChatChannels: SocialChatNavChannel[] }>(SOCIAL_CHAT_NAV, {
    skip: !user,
    pollInterval: NAV_POLL_MS,
    skipPollAttempt: isTabHidden,
  });
  // Posts of campaigns that somebody took down on their network, counted beside it until they are acknowledged.
  const { data: campaigns } = useQuery<{ socialCampaignDeletedPosts: SocialCampaignDeleted[] }>(SOCIAL_CAMPAIGN_DELETED, {
    skip: !mayUseChannel(roles, 'INSTAGRAM'),
    pollInterval: NAV_POLL_MS,
    skipPollAttempt: isTabHidden,
  });
  const channels = data?.socialChatChannels;
  const deleted = campaigns?.socialCampaignDeletedPosts;
  // What the counts' three-dot menus do: mark a network's chats read, or its deleted posts seen.
  const handlers = useNavMenuHandlers();
  const nav = useMemo(() => buildNav(roles ?? [], channels, deleted, handlers), [roles, channels, deleted, handlers]);

  return (
    <PortalAppShell config={appConfig} nav={nav} clearToken={clearToken} hasAppAccess={hasAppAccess} profileTo="/profile" headerActions={user ? <AlertBell /> : undefined}>
      {children}
    </PortalAppShell>
  );
}
