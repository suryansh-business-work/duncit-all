import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { answerQuery, resetApollo } from '../mocks/reel-apollo-mock';
import { makeChannel, makeChatAccount, makeChatSummary, makeUnsupported } from '../mocks';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn(async () => true) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));
const userCtx = vi.hoisted(() => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({
    formatDateTime: (d: Date | string) => `fmt:${String(d)}`,
    formatTime: (d: string) => `at:${d.slice(11, 16)}`,
    dayKey: (d?: Date | string | null) => (d ? (typeof d === 'string' ? d : d.toISOString()).slice(0, 10) : ''),
    dayLabel: (d?: string | null) => (d ? `day:${d.slice(0, 10)}` : ''),
    now: () => new Date('2026-11-24T12:00:00.000Z'),
  }),
}));

import DmOverviewPage from '../../src/pages/direct-messages/overview';
import { canManageChats } from '../../src/pages/direct-messages/roles';
import { networkOf } from '../../src/pages/direct-messages/copy';
import { SOCIAL_CHAT_CHANNELS, SOCIAL_CHAT_SUMMARIES, type SocialChatChannel } from '../../src/pages/direct-messages/queries';
import { dmPath } from '../../src/lib/routes';
import { isTabHidden } from '../../src/lib/visibility';

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

const renderPage = (channels?: SocialChatChannel[]) => {
  if (channels) answerQuery(SOCIAL_CHAT_CHANNELS, { data: { socialChatChannels: channels } });
  return renderWithProviders(<></>, {
    initialEntries: ['/dms'],
    routes: (
      <>
        <Route path="/dms" element={<DmOverviewPage />} />
        <Route path="*" element={<Where />} />
      </>
    ),
  });
};

beforeEach(() => {
  resetApollo();
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
});

describe('Direct Messages — every network', () => {
  it('opens the chat of a ready network, with its accounts, what waits and what its chat can carry', () => {
    renderPage([makeChannel(), makeUnsupported()]);
    const card = screen.getByTestId('dm-channel-INSTAGRAM');
    expect(within(card).getByText('Ready')).toBeInTheDocument();
    expect(within(card).getByText('2 unread · 5 open')).toBeInTheDocument();
    expect(within(card).getByTestId('dm-account-sa1')).toHaveTextContent('Duncit IGCan message');
    expect(within(card).getByTestId('dm-can-INSTAGRAM')).toHaveTextContent('Text up to 1,000 charactersImageAudioFileEmojiLocationTracked linksNo deleting: the API does not allow itNo editing: the API does not allow it');
    expect(within(card).getByRole('link', { name: 'Open Instagram chat' })).toHaveAttribute('href', '/dms/instagram');
  });

  it('says why a network has no chat here, and offers nothing to open', () => {
    renderPage([makeUnsupported(), makeUnsupported({ platform: 'YOUTUBE' }), makeUnsupported({ platform: 'LINKEDIN' })]);
    expect(within(screen.getByTestId('dm-channel-THREADS')).getByText(/no messaging in its API/)).toBeInTheDocument();
    expect(within(screen.getByTestId('dm-channel-YOUTUBE')).getByText('YouTube has no direct messages.')).toBeInTheDocument();
    expect(within(screen.getByTestId('dm-channel-LINKEDIN')).getByText(/only to partners it approves/)).toBeInTheDocument();
    expect(within(screen.getByTestId('dm-channel-THREADS')).getByText('No messages')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('sends whoever has nobody connected to Social accounts, and says what each account is missing', () => {
    renderPage([
      makeChannel({
        platform: 'X',
        enabled: false,
        can_delete: true,
        can_edit: true,
        accounts: [
          makeChatAccount({ id: 'perm', name: '', avatar_url: '', ready: false, missing_permission: 'dm.write' }),
          makeChatAccount({ id: 'old', ready: false, status: 'EXPIRED' }),
        ],
      }),
      makeChannel({ platform: 'FACEBOOK', enabled: false, accounts: [] }),
    ]);
    const x = screen.getByTestId('dm-channel-X');
    expect(within(x).getByText('Not connected')).toBeInTheDocument();
    expect(within(x).getByTestId('dm-account-perm')).toHaveTextContent('duncit._Needs the dm.write permission: reconnect it to grant it');
    expect(within(x).getByTestId('dm-account-old')).toHaveTextContent('Its connection expired: reconnect it');
    expect(within(x).getByText('Delete a sent message')).toBeInTheDocument();
    expect(within(x).queryByText(/No editing/)).not.toBeInTheDocument();
    expect(within(x).getByRole('link', { name: 'Connect X' })).toHaveAttribute('href', '/settings/social-accounts');
    expect(within(screen.getByTestId('dm-channel-FACEBOOK')).getByText('No account connected yet.')).toBeInTheDocument();
  });

  it('shows it is loading, and says when the networks cannot be read', () => {
    answerQuery(SOCIAL_CHAT_CHANNELS, { loading: true });
    const { unmount } = renderPage();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    unmount();
    answerQuery(SOCIAL_CHAT_CHANNELS, { error: new Error('Networks down') });
    renderPage();
    expect(screen.getByText('Networks down')).toBeInTheDocument();
  });

  it.each([
    ['its own network', makeChatSummary({ platform: 'FACEBOOK' }), '/dms/facebook?chat=dm1'],
    ['the first open network when the review covers them all', makeChatSummary({ platform: null }), '/dms/instagram?chat=dm1'],
  ])('opens a chat the AI review names on %s', (_name, summary, where) => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [summary] } });
    renderPage([makeChannel()]);
    fireEvent.click(screen.getByTestId('dm-review'));
    fireEvent.click(within(screen.getByTestId('chat-review-dialog')).getByRole('button', { name: 'Asha K' }));
    expect(screen.getByTestId('where')).toHaveTextContent(where);
  });

  it('stays where it is when no network can open the chat a review names', () => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [makeChatSummary({ platform: null })] } });
    renderPage([makeChannel({ enabled: false })]);
    fireEvent.click(screen.getByTestId('dm-review'));
    fireEvent.click(within(screen.getByTestId('chat-review-dialog')).getByRole('button', { name: 'Asha K' }));
    expect(screen.getByTestId('dm-overview-page')).toBeInTheDocument();
  });

  it('keeps the export from anyone but a manager', () => {
    userCtx.user = { user_id: 'u2', roles: ['MARKETING_EDITOR'] };
    renderPage([makeChannel()]);
    expect(screen.queryByTestId('dm-export')).not.toBeInTheDocument();
    expect(screen.getByTestId('dm-review')).toBeInTheDocument();
  });
});

describe('the page addresses and gates', () => {
  it('names a network’s chat, with the chat it opens on', () => {
    expect(dmPath('INSTAGRAM')).toBe('/dms/instagram');
    expect(dmPath('X', 'a/b')).toBe('/dms/x?chat=a%2Fb');
    expect(networkOf('facebook')).toBe('FACEBOOK');
    expect(networkOf('myspace')).toBeNull();
    expect(networkOf(undefined)).toBeNull();
  });

  it('lets only managers delete and export', () => {
    expect(canManageChats(['SUPER_ADMIN'])).toBe(true);
    expect(canManageChats(['MARKETING_MANAGER', 'USER'])).toBe(true);
    expect(canManageChats(['MARKETING_EDITOR', 'CITY_ADMIN'])).toBe(false);
    expect(canManageChats(null)).toBe(false);
  });

  it('knows when nobody is looking at the tab', () => {
    expect(isTabHidden()).toBe(false);
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(isTabHidden()).toBe(true);
    spy.mockRestore();
  });
});
