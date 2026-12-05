import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import type { NavMenuHandlers } from '../config/nav-menus';
import { ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, SOCIAL_CAMPAIGN_DELETED } from '../pages/campaigns/social/queries';
import { MARK_SOCIAL_CONVERSATIONS_READ, SOCIAL_CHAT_NAV } from '../pages/direct-messages/queries';

/**
 * What the sidebar's three-dot menus do: mark a network's unread chats read, or
 * its campaigns' deleted posts seen. Either way the counts are read again, and
 * the person is told how many it was, or why it did not save.
 */
export function useNavMenuHandlers(): NavMenuHandlers {
  const { t } = useTranslation();
  const [markRead] = useMutation<{ markSocialConversationsRead: number }>(MARK_SOCIAL_CONVERSATIONS_READ, {
    refetchQueries: [{ query: SOCIAL_CHAT_NAV }, 'SocialConversationsTable'],
  });
  const [markSeen] = useMutation<{ acknowledgeSocialChannelDeletions: number }>(ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, {
    refetchQueries: [{ query: SOCIAL_CAMPAIGN_DELETED }],
  });

  return useMemo<NavMenuHandlers>(
    () => ({
      markChatsRead: (platform) => {
        markRead({ variables: { platform } }).then(
          ({ data }) => {
            const count = data?.markSocialConversationsRead ?? 0;
            notifySuccess(t('marketing.chats.navMarkedRead', { count, vars: { count } }));
          },
          (error: unknown) => notifyError(parseApiError(error, t('marketing.chats.navMarkReadFailed'))),
        );
      },
      markDeletedSeen: (channel) => {
        markSeen({ variables: { channel } }).then(
          ({ data }) => {
            const count = data?.acknowledgeSocialChannelDeletions ?? 0;
            notifySuccess(t('marketing.campaigns.social.deleted.navSeen', { count, vars: { count } }));
          },
          (error: unknown) => notifyError(parseApiError(error, t('marketing.campaigns.social.deleted.failed'))),
        );
      },
    }),
    [markRead, markSeen, t],
  );
}
