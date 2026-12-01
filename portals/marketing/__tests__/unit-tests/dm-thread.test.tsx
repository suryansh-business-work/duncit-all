import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useTheme } from '@mui/material/styles';
import { CHAT_THEME, ChatThemeContext, SAVE_CHAT_THEME, useChatBubble, type ChatTheme } from '@duncit/shell';
import { CHAT_THEMES } from '@duncit/theme';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, resetApollo } from '../mocks/reel-apollo-mock';
import { makeChannel, makeChatActions, makeChatClick, makeDmMessage, makeInsight, makeThread } from '../mocks';
import { __setTableRows, tableById } from './table-mock';
import type { SocialMessage } from '../../src/pages/inbox-page/dm.queries';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn(async () => true) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
const tableFetch = vi.hoisted(() => vi.fn());
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      tableFetch(...args);
      return mock.useApolloTableFetch();
    },
  };
});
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
const clipboard = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), copyToClipboard: clipboard }));

import ThreadPane from '../../src/pages/direct-messages/thread/ThreadPane';
import { SOCIAL_CHAT_LINK_CLICKS, SOCIAL_CHAT_LINK_INSIGHTS } from '../../src/pages/direct-messages/queries';

type PaneProps = Parameters<typeof ThreadPane>[0];

const renderPane = (over: Partial<PaneProps> = {}) => {
  const props: PaneProps = { thread: makeThread(), channel: makeChannel(), actions: makeChatActions(), onBack: vi.fn(), onDetails: vi.fn(), ...over };
  renderWithProviders(<ThreadPane {...props} />);
  return props;
};

const withMessages = (...messages: Partial<SocialMessage>[]) => makeThread({ messages: messages.map((message) => makeDmMessage(message)) });
const bubble = (id: string) => screen.getByTestId(`chat-bubble-${id}`);
const menuOf = (id: string) => {
  fireEvent.contextMenu(bubble(id), { clientX: 5, clientY: 7 });
  return within(screen.getByRole('menu'));
};

beforeEach(() => {
  resetApollo();
  __setTableRows([]);
  vi.clearAllMocks();
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
});

describe('the messages', () => {
  it('shows each day once, ours with who sent it, and a refused one with why', () => {
    renderPane({
      thread: withMessages(
        { id: 'a', sent_at: '2026-11-23T09:00:00.000Z' },
        { id: 'b', sent_at: '2026-11-24T10:00:00.000Z', direction: 'OUT', status: 'SENT', text: 'Two spots left', sent_by_name: 'Dee', tag: 'HUMAN_AGENT' },
        { id: 'c', sent_at: '2026-11-24T10:05:00.000Z', direction: 'OUT', status: 'SENT', automated: true },
        { id: 'd', sent_at: null, direction: 'OUT', status: 'FAILED', error: 'Window closed' }
      ),
    });
    expect(screen.getAllByTestId('chat-day').map((chip) => chip.textContent)).toEqual(['day:2026-11-23', 'day:2026-11-24', '']);
    expect(screen.getByTestId('chat-message-b')).toHaveTextContent('Two spots leftDee · at:10:00Human agent reply');
    expect(screen.getByTestId('chat-message-c')).toHaveTextContent('Auto-reply');
    expect(screen.getByTestId('chat-failed-d')).toHaveTextContent('Not sent: Window closed');
    expect(screen.getByTestId('chat-messages')).toHaveAttribute('data-faded', 'false');
  });

  it('plays what can be played, shows pictures, and links the rest', () => {
    renderPane({
      thread: withMessages({
        id: 'm',
        text: '',
        attachments: [
          { type: 'image', url: 'https://cdn/i.jpg', name: 'Court.jpg' },
          { type: 'sticker', url: 'https://cdn/s.png', name: '' },
          { type: 'video', url: 'https://cdn/v.mp4', name: '' },
          { type: 'audio', url: 'https://cdn/a.mp3', name: 'voice.mp3' },
          { type: 'file', url: 'https://cdn/f.pdf', name: 'Menu.pdf' },
        ],
      }),
    });
    const box = within(bubble('m'));
    expect(box.getByRole('img', { name: 'Court.jpg' })).toHaveAttribute('src', 'https://cdn/i.jpg');
    expect(box.getByRole('img', { name: 'Attachment (sticker)' })).toBeInTheDocument();
    expect(box.getByLabelText('Attachment (video)')).toHaveAttribute('src', 'https://cdn/v.mp4');
    expect(box.getByLabelText('voice.mp3')).toHaveAttribute('src', 'https://cdn/a.mp3');
    expect(box.getByRole('link', { name: 'Menu.pdf' })).toHaveAttribute('href', 'https://cdn/f.pdf');
  });

  it('shows a place by its name or its coordinates, the clicks of tracked links, and a deleted message as gone', () => {
    const link = { id: 'sl1', url: 'https://duncit.com/a', short_url: 'https://duncit.com/Ab1cd2EF', clicks: 1, last_clicked_at: null };
    renderPane({
      thread: withMessages(
        { id: 'named', location: { latitude: 12.9, longitude: 77.6, label: 'HSR Court' } },
        { id: 'bare', location: { latitude: 1, longitude: 2, label: '' } },
        { id: 'links', links: [link, { ...link, id: 'sl2', clicks: 3 }] },
        { id: 'gone', text: '', deleted_at: '2026-11-24T11:00:00.000Z' }
      ),
    });
    expect(within(bubble('named')).getByRole('link', { name: 'HSR Court' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=12.9,77.6');
    expect(within(bubble('bare')).getByRole('link', { name: 'Location (1,2)' })).toBeInTheDocument();
    expect(within(bubble('links')).getByTestId('chat-clicks')).toHaveTextContent('4 link clicks');
    expect(bubble('gone')).toHaveTextContent('This message was deleted.');
  });

  it('says there is nothing yet', () => {
    renderPane({ thread: makeThread({ messages: [] }) });
    expect(screen.getByText('No messages yet.')).toBeInTheDocument();
  });
});

describe('a message’s menu', () => {
  it('opens on a right-click or its button, copies the words and says so', async () => {
    renderPane({ thread: withMessages({ id: 'm', text: 'Hello' }) });
    fireEvent.click(screen.getByTestId('chat-more-m'));
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Copy text' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message copied.', 'success'));
    expect(clipboard).toHaveBeenCalledWith('Hello');
    clipboard.mockResolvedValueOnce(false);
    fireEvent.click(menuOf('m').getByRole('menuitem', { name: 'Copy text' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The message could not be copied. Select it and copy it instead.', 'error'));
  });

  it('closes without doing anything, and offers the person’s message neither Edit nor Delete', async () => {
    renderPane({ thread: withMessages({ id: 'm', text: '' }) });
    const menu = menuOf('m');
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Copy text']);
    expect(menu.getByRole('menuitem')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('says why a sent message cannot be edited or deleted on this network', () => {
    renderPane({ thread: withMessages({ id: 'm', direction: 'OUT', status: 'SENT' }) });
    const menu = menuOf('m');
    expect(menu.getByRole('menuitem', { name: /Edit/ })).toHaveTextContent('does not let a sent message be edited');
    expect(menu.getByRole('menuitem', { name: /Delete/ })).toHaveTextContent('does not let a sent message be deleted');
    expect(menu.getByRole('menuitem', { name: /Delete/ })).toHaveAttribute('aria-disabled', 'true');
  });

  const x = makeChannel({ platform: 'X', can_delete: true, can_edit: true, windowed: false });

  it('deletes a message the network lets go, once the person is sure', async () => {
    const props = renderPane({ channel: x, thread: withMessages({ id: 'm', direction: 'OUT', status: 'SENT', can_delete: true }) });
    dialogsMock.confirm.mockResolvedValueOnce(false);
    fireEvent.click(menuOf('m').getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete this message?', destructive: true })));
    expect(props.actions.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(menuOf('m').queryByRole('menuitem', { name: /Edit/ })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(props.actions.remove).toHaveBeenCalledWith('m'));
  });

  it('keeps Delete from a message that cannot go and from anyone but a manager', async () => {
    userCtx.user = { user_id: 'u2', roles: ['MARKETING_EDITOR'] };
    renderPane({ channel: x, thread: withMessages({ id: 'no', direction: 'OUT', status: 'FAILED' }, { id: 'yes', direction: 'OUT', status: 'SENT', can_delete: true }) });
    expect(menuOf('no').getByRole('menuitem', { name: /Delete/ })).toHaveTextContent('This message cannot be deleted on the network');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(menuOf('yes').getByRole('menuitem', { name: /Delete/ })).toHaveTextContent('Only a marketing manager can delete a message');
    expect(screen.queryByTestId('chat-export-this')).not.toBeInTheDocument();
  });

  it('shows who opened the links in a message', async () => {
    const never = makeInsight({ link: { ...makeInsight().link, id: 'sl2', clicks: 0, last_clicked_at: null } });
    answerQuery(SOCIAL_CHAT_LINK_INSIGHTS, { data: { socialChatLinkInsights: [makeInsight(), never] } });
    renderPane({ thread: withMessages({ id: 'm', direction: 'OUT', status: 'SENT', links: [{ ...makeInsight().link }] }) });
    fireEvent.click(menuOf('m').getByRole('menuitem', { name: 'Link insights' }));
    const dialog = await screen.findByTestId('chat-insights');
    const opened = within(dialog).getByTestId('chat-insight-sl1');
    expect(opened).toHaveTextContent('https://duncit.com/Ab1cd2EF');
    expect(opened).toHaveTextContent('4 clicks from 3 visitors. Last opened fmt:2026-11-30T10:00:00.000Z.');
    expect(opened).toHaveTextContent('India');
    expect(opened).toHaveTextContent('No clicks yet');
    expect(within(opened).getByRole('link', { name: 'Full analytics of this link' })).toHaveAttribute('href', '/short-links/sl1');
    expect(within(dialog).getByTestId('chat-insight-sl2')).toHaveTextContent('Not opened yet.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('chat-insights')).not.toBeInTheDocument());
  });

  it('opens from the clicks on the bubble: each click with who made it, when and how many times', async () => {
    answerQuery(SOCIAL_CHAT_LINK_INSIGHTS, { data: { socialChatLinkInsights: [makeInsight()] } });
    __setTableRows([
      makeChatClick({ id: 'k1', visitor_name: 'Asha K', visitor_no: 1, visitor_clicks: 3, clicked_at: '2026-11-30T10:00:00.000Z' }),
      makeChatClick({ id: 'k2', visitor_no: 2, visitor_clicks: 1 }),
      makeChatClick({ id: 'k3', visitor_no: null, visitor_clicks: null, consent_signal: 'NO_CONSENT' }),
    ]);
    renderPane({ thread: withMessages({ id: 'm', direction: 'OUT', status: 'SENT', links: [{ ...makeInsight().link, clicks: 1 }] }) });
    const chip = within(bubble('m')).getByRole('button', { name: '1 link click' });
    expect(chip).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(chip);
    const dialog = await screen.findByTestId('chat-insights');
    expect(within(dialog).getByRole('heading', { name: 'Who clicked, and when' })).toBeInTheDocument();
    expect(tableFetch).toHaveBeenCalledWith(expect.anything(), SOCIAL_CHAT_LINK_CLICKS, 'socialChatLinkClicks', { extraVariables: { message_id: 'm', link_id: 'sl1' } }, ['m', 'sl1']);
    await waitFor(() => expect(tableById('marketing-chat-link-clicks')).toHaveTextContent('Asha K'));
    const table = tableById('marketing-chat-link-clicks');
    expect(table).toHaveTextContent('Asha K3');
    expect(table).toHaveTextContent('Visitor 21');
    expect(table).toHaveTextContent('Not identified—');
    expect(table).toHaveTextContent('2026-11-30T10:00:00.000Z');
    expect(table).toHaveTextContent('Pune, MH, IN');
  });

  it('keeps the clicks readable on our coloured bubble', () => {
    answerQuery(CHAT_THEME, { data: { chatTheme: 'BRAND' } });
    renderPane({ thread: withMessages({ id: 'm', direction: 'OUT', status: 'SENT', links: [{ ...makeInsight().link }] }) });
    const chip = getComputedStyle(within(bubble('m')).getByTestId('chat-clicks'));
    // The chip sits on the page's own surface, so its words are the page's ink and not the bubble's.
    expect(chip.color).not.toBe(getComputedStyle(bubble('m')).color);
    expect(chip.color).toBe(getComputedStyle(document.body).color);
  });

  it('says when the insights cannot be read', async () => {
    answerQuery(SOCIAL_CHAT_LINK_INSIGHTS, { loading: true, error: new Error('Stats down') });
    renderPane({ thread: withMessages({ id: 'm', links: [{ ...makeInsight().link }] }) });
    fireEvent.click(menuOf('m').getByRole('menuitem', { name: 'Link insights' }));
    const dialog = await screen.findByTestId('chat-insights');
    expect(within(dialog).getByText('Stats down')).toBeInTheDocument();
    expect(within(dialog).getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
  });
});

describe('answering', () => {
  it('sends what was typed into this chat', async () => {
    const props = renderPane();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: ' See you ' } });
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(props.actions.send).toHaveBeenCalledWith({ text: 'See you' }));
  });

  it('closes the box with why, since when and what to do, and fades the chat', () => {
    renderPane({ thread: makeThread({}, { window_state: 'CLOSED', window_closes_at: null }) });
    expect(screen.queryByTestId('chat-composer')).not.toBeInTheDocument();
    const closed = screen.getByTestId('chat-closed');
    expect(closed).toHaveTextContent('Chat window closed');
    expect(closed).toHaveTextContent('The person last wrote fmt:2026-11-24T10:00:00.000Z.');
    expect(closed).toHaveTextContent('Reply from the Instagram or Messenger app');
    expect(screen.getByTestId('chat-messages')).toHaveAttribute('data-faded', 'true');
    expect(bubble('m1')).toHaveTextContent('Is Sunday full?');
  });

  it('says nobody has written yet when the window never opened', () => {
    renderPane({ thread: makeThread({}, { window_state: 'CLOSED', last_inbound_at: null }) });
    expect(screen.getByTestId('chat-closed')).toHaveTextContent('This person has not written yet.');
  });

  it('warns while only a person may reply, and names a missing permission instead of a box', () => {
    renderPane({ thread: makeThread({}, { window_state: 'HUMAN_AGENT' }) });
    expect(screen.getByTestId('dm-window-HUMAN_AGENT')).toBeInTheDocument();
    expect(screen.getByTestId('chat-composer')).toBeInTheDocument();
  });

  it('names the missing permission instead of a box', () => {
    renderPane({ thread: makeThread({ missing_permission: 'instagram_manage_messages' }) });
    expect(screen.getByText(/Sending needs the instagram_manage_messages permission/)).toBeInTheDocument();
    expect(screen.queryByTestId('chat-composer')).not.toBeInTheDocument();
  });
});

describe('the chat’s header', () => {
  it('names the person, the account and the score, and goes back, to the details and to this chat’s export', async () => {
    const props = renderPane({ thread: makeThread({}, { chat_score: 86, chat_label: 'HOT_LEAD' }) });
    expect(screen.getByRole('heading', { level: 2, name: 'Asha K' })).toBeInTheDocument();
    expect(screen.getByText('@asha.k · Duncit IG')).toBeInTheDocument();
    expect(screen.getByTestId('chat-score')).toHaveTextContent('Hot lead 86/100');
    fireEvent.click(screen.getByTestId('chat-back'));
    expect(props.onBack).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('chat-details-open'));
    expect(props.onDetails).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('chat-export-this'));
    const dialog = screen.getByTestId('chat-export-dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('chat-export-dialog')).not.toBeInTheDocument());
  });

  it('falls back to the username, then to Unknown, and shows no score before there is one', () => {
    renderPane({ thread: makeThread({}, { participant: { external_id: 'p', username: '', name: '', avatar_url: '', profile_url: '' } }) });
    expect(screen.getByRole('heading', { level: 2, name: 'Unknown' })).toBeInTheDocument();
    expect(screen.getByText('Duncit IG')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-score')).not.toBeInTheDocument();
  });
});

describe('the look of our messages', () => {
  /** The fill and ink a theme gives on this page, for the bubble that should wear it. */
  function Swatch({ theme }: Readonly<{ theme: ChatTheme }>) {
    const { bgcolor, color } = useChatBubble()(useTheme());
    return <div data-testid={`look-${theme}`} style={{ backgroundColor: bgcolor, color }} />;
  }
  const lookOf = (id: string) => {
    const { backgroundColor, color } = getComputedStyle(screen.getByTestId(id));
    return { backgroundColor, color };
  };
  const renderThemed = () => {
    const props: PaneProps = {
      thread: withMessages({ id: 'theirs' }, { id: 'ours', direction: 'OUT', status: 'SENT' }),
      channel: makeChannel(),
      actions: makeChatActions(),
      onBack: vi.fn(),
      onDetails: vi.fn(),
    };
    renderWithProviders(
      <>
        <ThreadPane {...props} />
        {CHAT_THEMES.map((theme) => (
          <ChatThemeContext key={theme} value={theme}>
            <Swatch theme={theme} />
          </ChatThemeContext>
        ))}
      </>
    );
  };

  it.each(CHAT_THEMES.map((theme) => [theme]))('is %s when that is the theme the server keeps, and theirs stays as it is', (theme) => {
    answerQuery(CHAT_THEME, { data: { chatTheme: theme } });
    renderThemed();
    expect(lookOf('chat-bubble-ours')).toEqual(lookOf(`look-${theme}`));
    expect(lookOf('chat-bubble-theirs')).not.toEqual(lookOf('look-SOFT'));
  });

  it('is the soft one until a theme is known', () => {
    renderThemed();
    expect(lookOf('chat-bubble-ours')).toEqual(lookOf('look-SOFT'));
    expect(lookOf('look-SOFT')).not.toEqual(lookOf('look-BRAND'));
  });

  it('is picked from the settings button in the header: it shows at once and is saved', async () => {
    answerQuery(CHAT_THEME, { data: { chatTheme: 'GREY' } });
    renderThemed();
    const theirs = lookOf('chat-bubble-theirs');
    fireEvent.click(screen.getByRole('button', { name: 'Chat settings' }));
    expect(screen.getByRole('menuitemradio', { name: 'Grey', checked: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Duncit red' }));
    expect(lookOf('chat-bubble-ours')).toEqual(lookOf('look-BRAND'));
    expect(lookOf('chat-bubble-theirs')).toEqual(theirs);
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Chat theme saved for all your chats.', 'success'));
    expect(mutationOf(SAVE_CHAT_THEME)).toHaveBeenCalledWith({ variables: { theme: 'BRAND' }, refetchQueries: ['ChatTheme'] });
  });

  it('steps back when the pick could not be saved, and says why', async () => {
    answerQuery(CHAT_THEME, { data: { chatTheme: 'GREEN' } });
    mutationOf(SAVE_CHAT_THEME).mockRejectedValue(new Error('Not saved'));
    renderThemed();
    fireEvent.click(screen.getByTestId('chat-settings'));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Amber' }));
    expect(lookOf('chat-bubble-ours')).toEqual(lookOf('look-AMBER'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Not saved', 'error'));
    expect(lookOf('chat-bubble-ours')).toEqual(lookOf('look-GREEN'));
  });

  it('is anyone’s to pick, whatever their role', () => {
    userCtx.user = { user_id: 'u2', roles: ['MARKETING_EDITOR'] };
    renderThemed();
    expect(screen.getByTestId('chat-settings')).toBeEnabled();
    expect(screen.queryByTestId('chat-export-this')).not.toBeInTheDocument();
  });
});
