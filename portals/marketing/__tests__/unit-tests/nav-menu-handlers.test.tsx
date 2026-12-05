/**
 * What the sidebar's three-dot menus do beyond opening a list: mark a network's
 * unread chats read, or its campaigns' deleted posts seen. The person is told
 * how many it was, or the server's reason when it did not save; nothing is
 * swallowed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { answer } from '../mocks/campaigns.mock';
import { renderWithProviders } from '../testkit';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import { useNavMenuHandlers } from '../../src/components/useNavMenuHandlers';
import { ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, SOCIAL_CAMPAIGN_DELETED } from '../../src/pages/campaigns/social/queries';
import { MARK_SOCIAL_CONVERSATIONS_READ, SOCIAL_CHAT_NAV } from '../../src/pages/direct-messages/queries';

/** The two actions, as buttons a test can press. */
function Menus() {
  const { markChatsRead, markDeletedSeen } = useNavMenuHandlers();
  return (
    <>
      <button type="button" onClick={() => markChatsRead('INSTAGRAM')}>
        read
      </button>
      <button type="button" onClick={() => markDeletedSeen('YOUTUBE')}>
        seen
      </button>
    </>
  );
}

const counts = [answer(SOCIAL_CHAT_NAV, { socialChatChannels: [] }), answer(SOCIAL_CAMPAIGN_DELETED, { socialCampaignDeletedPosts: [] })];

beforeEach(() => vi.clearAllMocks());

describe('Mark all as read', () => {
  it('marks that network’s chats read and says how many', async () => {
    const asked: unknown[] = [];
    renderWithProviders(<Menus />, { mocks: [answer(MARK_SOCIAL_CONVERSATIONS_READ, { markSocialConversationsRead: 4 }, { onRequest: (variables) => asked.push(variables) }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'read' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Marked 4 chats as read.'));
    expect(asked).toEqual([{ platform: 'INSTAGRAM' }]);
    expect(toasts.notifyError).not.toHaveBeenCalled();
  });

  it('says one chat in the singular', async () => {
    renderWithProviders(<Menus />, { mocks: [answer(MARK_SOCIAL_CONVERSATIONS_READ, { markSocialConversationsRead: 1 }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'read' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Marked 1 chat as read.'));
  });

  it('says none when the answer carries no figure, rather than a blank', async () => {
    renderWithProviders(<Menus />, { mocks: [answer(MARK_SOCIAL_CONVERSATIONS_READ, { markSocialConversationsRead: null }), answer(ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, { acknowledgeSocialChannelDeletions: null }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'read' }));
    fireEvent.click(screen.getByRole('button', { name: 'seen' }));
    await waitFor(() => expect(toasts.notifySuccess.mock.calls.flat().sort()).toEqual(['Marked 0 chats as read.', 'Marked 0 deleted posts as seen.']));
  });

  it('gives the server’s reason when it is refused', async () => {
    renderWithProviders(<Menus />, { mocks: [answer(MARK_SOCIAL_CONVERSATIONS_READ, {}, { failWith: 'You may not do that' }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'read' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('You may not do that'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });
});

describe('Mark all as seen', () => {
  it('marks that network’s deleted posts seen and says how many', async () => {
    const asked: unknown[] = [];
    renderWithProviders(<Menus />, { mocks: [answer(ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, { acknowledgeSocialChannelDeletions: 2 }, { onRequest: (variables) => asked.push(variables) }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'seen' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Marked 2 deleted posts as seen.'));
    expect(asked).toEqual([{ channel: 'YOUTUBE' }]);
  });

  it('gives the server’s reason when it is refused', async () => {
    renderWithProviders(<Menus />, { mocks: [answer(ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS, {}, { failWith: 'Deleted posts are kept only for the social networks.' }), ...counts] });
    fireEvent.click(screen.getByRole('button', { name: 'seen' }));
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Deleted posts are kept only for the social networks.'));
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });
});
