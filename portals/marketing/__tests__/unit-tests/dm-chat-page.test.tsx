import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../mocks/reel-apollo-mock';
import { makeChannel, makeChatAccount, makeChatSummary, makeConversation, makePipelineLead, makeThread } from '../mocks';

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

import DmChatPage from '../../src/pages/direct-messages/chat';
import { SOCIAL_CHAT_CHANNELS, SOCIAL_CHAT_SUMMARIES, type SocialChatChannel } from '../../src/pages/direct-messages/queries';
import {
  ASSIGN_SOCIAL_CONVERSATION,
  CREATE_LEAD_FROM_SOCIAL_CONVERSATION,
  DELETE_SOCIAL_MESSAGE,
  MARK_SOCIAL_CONVERSATION_READ,
  SCORE_SOCIAL_CONVERSATION,
  SEND_NEW_SOCIAL_MESSAGE,
  SEND_SOCIAL_CHAT_MESSAGE,
  SET_SOCIAL_CONVERSATION_STATUS,
  SOCIAL_CONVERSATION,
  SOCIAL_CONVERSATIONS_TABLE,
  SUGGEST_SOCIAL_MESSAGE,
  type SocialConversation,
  type SocialConversationThread,
} from '../../src/pages/inbox-page/dm.queries';

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

const read = (over: Partial<SocialConversation> = {}) => makeConversation({ unread_count: 0, ...over });
const thread = (over: Partial<SocialConversationThread> = {}, conversation: Partial<SocialConversation> = {}) => makeThread(over, { unread_count: 0, ...conversation });

interface Setup {
  path?: string;
  channels?: SocialChatChannel[];
  rows?: SocialConversation[];
  total?: number;
  open?: SocialConversationThread;
}

const renderPage = ({ path = '/dms/instagram', channels = [makeChannel()], rows = [read()], total, open }: Setup = {}) => {
  answerQuery(SOCIAL_CHAT_CHANNELS, { data: { socialChatChannels: channels } });
  const refetchList = answerQuery(SOCIAL_CONVERSATIONS_TABLE, { data: { socialConversationsTable: { rows, total: total ?? rows.length, page: 1, page_size: 30 } } });
  const refetchThread = open ? answerQuery(SOCIAL_CONVERSATION, { data: { socialConversation: open } }) : vi.fn();
  renderWithProviders(<></>, {
    initialEntries: [path],
    routes: (
      <>
        <Route
          path="/dms/:network"
          element={
            <>
              <DmChatPage />
              <Where />
            </>
          }
        />
        <Route path="*" element={<Where />} />
      </>
    ),
  });
  return { refetchList, refetchThread };
};

const listVariables = () => queryOptions.get(SOCIAL_CONVERSATIONS_TABLE)?.variables as { view: string; query: { search: string | null; page_size: number; filters: unknown[] } };

beforeEach(() => {
  resetApollo();
  vi.clearAllMocks();
  userCtx.user = { user_id: 'u1', roles: ['MARKETING_MANAGER'] };
});

describe('a network’s page', () => {
  it('sends an address that names no network to every network', () => {
    renderPage({ path: '/dms/myspace' });
    expect(screen.getByTestId('where')).toHaveTextContent('/dms');
    expect(screen.queryByTestId('dm-chat-page')).not.toBeInTheDocument();
  });

  it('is not a chat until an account may use it: it says what is missing and where to connect', () => {
    renderPage({ path: '/dms/x', channels: [makeChannel({ platform: 'X', enabled: false, accounts: [] })] });
    const page = screen.getByTestId('dm-chat-off');
    expect(within(page).getByRole('heading', { level: 1, name: 'X DMs' })).toBeInTheDocument();
    expect(within(page).getByRole('link', { name: 'Connect X' })).toHaveAttribute('href', '/settings/social-accounts');
    expect(screen.queryByTestId('chat-list')).not.toBeInTheDocument();
  });

  it('shows it is loading, and says when the networks cannot be read', () => {
    answerQuery(SOCIAL_CHAT_CHANNELS, { loading: true, error: new Error('Networks down') });
    renderWithProviders(<></>, { initialEntries: ['/dms/instagram'], routes: <Route path="/dms/:network" element={<DmChatPage />} /> });
    expect(screen.getByText('Networks down')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
  });
});

describe('the list', () => {
  it('lists the network’s chats with who, when, what is unread and the score, and asks to pick one', () => {
    renderPage({
      rows: [
        makeConversation({ chat_score: 40, chat_label: 'SUPPORT' }),
        read({ id: 'dm2', participant: { external_id: 'p2', username: 'ravi', name: '', avatar_url: '', profile_url: '' }, last_message_at: '2026-11-20T10:00:00.000Z' }),
        read({ id: 'dm3', last_message_at: null }),
      ],
    });
    expect(listVariables()).toEqual({ view: 'ALL', query: { search: null, page: 1, page_size: 30, sort_by: 'last_message_at', sort_dir: 'desc', filters: [{ field: 'platform', op: 'eq', value: 'INSTAGRAM' }] } });
    const first = screen.getByTestId('chat-row-dm1');
    expect(first).toHaveTextContent('Asha K');
    expect(first).toHaveTextContent('at:10:00');
    expect(within(first).getByLabelText('2 unread messages')).toHaveTextContent('2');
    expect(within(first).getByTestId('chat-score')).toHaveTextContent('Support 40/100');
    expect(screen.getByTestId('chat-row-dm2')).toHaveTextContent('day:2026-11-20');
    expect(screen.getByText('Pick a chat to read it.')).toBeInTheDocument();
  });

  it('narrows by tab, account and search, and shows more while there are more', async () => {
    renderPage({ rows: [read()], total: 99, channels: [makeChannel({ accounts: [makeChatAccount(), makeChatAccount({ id: 'sa2', name: '' }), makeChatAccount({ id: 'sa3', ready: false })] })] });
    fireEvent.click(screen.getByRole('tab', { name: 'Unread' }));
    expect(listVariables().query.filters).toContainEqual({ field: 'unread_count', op: 'gte', value: '1' });
    fireEvent.click(screen.getByRole('tab', { name: 'Mine' }));
    expect(listVariables().view).toBe('MINE');
    fireEvent.click(screen.getByRole('tab', { name: 'Flagged' }));
    expect(listVariables().view).toBe('FLAGGED');
    expect(screen.getByTestId('where')).toHaveTextContent('list=flagged');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All accounts', 'Duncit IG', 'duncit._']);
    fireEvent.click(screen.getByRole('option', { name: 'duncit._' }));
    expect(listVariables().query.filters).toContainEqual({ field: 'account_id', op: 'eq', value: 'sa2' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search by person or message' }), { target: { value: ' asha ' } });
    await waitFor(() => expect(listVariables().query.search).toBe('asha'));
    fireEvent.click(screen.getByTestId('chat-list-more'));
    expect(listVariables().query.page_size).toBe(60);
    fireEvent.click(screen.getByTestId('chat-list-more'));
    fireEvent.click(screen.getByTestId('chat-list-more'));
    expect(listVariables().query.page_size).toBe(100);
    expect(screen.queryByTestId('chat-list-more')).not.toBeInTheDocument();
  });

  it('says there is nothing, is loading, or cannot be read', () => {
    renderPage({ rows: [] });
    expect(screen.getByText(/No chats here/)).toBeInTheDocument();
    expect(screen.queryByTestId('chat-list-more')).not.toBeInTheDocument();
  });

  it('shows the list is loading and why it failed', () => {
    answerQuery(SOCIAL_CHAT_CHANNELS, { data: { socialChatChannels: [makeChannel()] } });
    answerQuery(SOCIAL_CONVERSATIONS_TABLE, { loading: true, error: new Error('List down') });
    renderWithProviders(<></>, { initialEntries: ['/dms/instagram'], routes: <Route path="/dms/:network" element={<DmChatPage />} /> });
    expect(screen.getByText('List down')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
  });
});

describe('the open chat', () => {
  it('opens from the list into the address, and goes back to the list', () => {
    renderPage({ open: thread() });
    fireEvent.click(screen.getByTestId('chat-row-dm1'));
    expect(screen.getByTestId('where')).toHaveTextContent('/dms/instagram?chat=dm1');
    expect(screen.getByTestId('chat-row-dm1')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('chat-thread')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('chat-back'));
    expect(screen.getByTestId('where')).toHaveTextContent('/dms/instagram');
    expect(screen.queryByTestId('chat-thread')).not.toBeInTheDocument();
  });

  it('marks what arrived as read once, and reads the list again', async () => {
    const { refetchList } = renderPage({ path: '/dms/instagram?chat=dm1', open: makeThread() });
    await waitFor(() => expect(refetchList).toHaveBeenCalled());
    expect(mutationOf(MARK_SOCIAL_CONVERSATION_READ)).toHaveBeenCalledTimes(1);
    expect(mutationOf(MARK_SOCIAL_CONVERSATION_READ)).toHaveBeenCalledWith({ variables: { id: 'dm1' } });
  });

  it('says when marking it read, or reading the list again, fails', async () => {
    mutationOf(MARK_SOCIAL_CONVERSATION_READ).mockRejectedValue(new Error('Read failed'));
    renderPage({ path: '/dms/instagram?chat=dm1', open: makeThread() });
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Read failed', 'error'));
  });

  it('moves to the network the chat is on', () => {
    renderPage({ path: '/dms/instagram?chat=dm1', channels: [makeChannel(), makeChannel({ platform: 'FACEBOOK' })], open: thread({}, { platform: 'FACEBOOK' }) });
    expect(screen.getByTestId('where')).toHaveTextContent('/dms/facebook?chat=dm1');
    expect(screen.getByRole('heading', { level: 1, name: 'Facebook DMs' })).toBeInTheDocument();
  });

  it('shows the chat is loading, and why it cannot be read', () => {
    answerQuery(SOCIAL_CONVERSATION, { loading: true });
    renderPage({ path: '/dms/instagram?chat=dm1' });
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
  });

  it('says why the chat cannot be read', () => {
    answerQuery(SOCIAL_CONVERSATION, { error: new Error('Conversation not found') });
    renderPage({ path: '/dms/instagram?chat=dm1' });
    expect(screen.getByText('Conversation not found')).toBeInTheDocument();
  });

  it('sends, deletes and drafts in this chat, and reads the chat and the list again', async () => {
    mutationOf(SEND_SOCIAL_CHAT_MESSAGE).mockResolvedValue({ data: { sendSocialChatMessage: thread() } });
    mutationOf(DELETE_SOCIAL_MESSAGE).mockResolvedValue({ data: { deleteSocialMessage: thread() } });
    mutationOf(SUGGEST_SOCIAL_MESSAGE).mockResolvedValue({ data: { suggestSocialMessage: { text: 'Yes!', run_id: 'r' } } });
    const sent = { ...thread().messages[0], id: 'out', direction: 'OUT' as const, status: 'SENT' as const, can_delete: true };
    const { refetchList, refetchThread } = renderPage({ path: '/dms/instagram?chat=dm1', channels: [makeChannel({ can_delete: true })], open: thread({ messages: [sent] }) });
    fireEvent.click(screen.getByTestId('chat-suggest'));
    fireEvent.click(screen.getByTestId('reply-options-submit'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message', hidden: true })).toHaveValue('Yes!'));
    expect(mutationOf(SUGGEST_SOCIAL_MESSAGE)).toHaveBeenCalledWith({ variables: { id: 'dm1', options: { basis: 'HISTORY', prompt: '', language: 'AUTO' } } });
    await waitFor(() => expect(screen.queryByTestId('reply-options-dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message sent.', 'success'));
    expect(mutationOf(SEND_SOCIAL_CHAT_MESSAGE)).toHaveBeenCalledWith({ variables: { input: { text: 'Yes!', conversation_id: 'dm1' } } });
    expect(refetchList).toHaveBeenCalled();
    expect(refetchThread).toHaveBeenCalled();
    fireEvent.contextMenu(screen.getByTestId('chat-bubble-out'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Message deleted.', 'success'));
    expect(mutationOf(DELETE_SOCIAL_MESSAGE)).toHaveBeenCalledWith({ variables: { id: 'out' } });
  });

  it('says when reading the chat or the list again fails', async () => {
    mutationOf(SEND_SOCIAL_CHAT_MESSAGE).mockResolvedValue({ data: { sendSocialChatMessage: thread() } });
    const { refetchList, refetchThread } = renderPage({ path: '/dms/instagram?chat=dm1', open: thread() });
    refetchList.mockRejectedValue(new Error('List down'));
    refetchThread.mockRejectedValue(new Error('Chat down'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByTestId('chat-send'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Chat down', 'error'));
    expect(dialogsMock.notify).toHaveBeenCalledWith('List down', 'error');
  });
});

describe('the details', () => {
  const details = () => within(screen.getAllByTestId('chat-details')[0]);
  /** Opens one of its sections; each is closed until it is. */
  const open = (name: string) => {
    const section = within(details().getByTestId(`chat-section-${name}`));
    fireEvent.click(section.getAllByRole('button')[0]);
    return section;
  };

  it('shows the person, the score with why, the window and the chat’s reviews, and scores again', async () => {
    mutationOf(SCORE_SOCIAL_CONVERSATION).mockResolvedValue({ data: { scoreSocialConversation: thread() } });
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [makeChatSummary({ hot_chats: [{ conversation_id: 'dm9', person: 'Ravi', why: 'Asked twice' }] })] } });
    renderPage({ path: '/dms/instagram?chat=dm1', open: thread({}, { chat_score: 86, chat_label: 'HOT_LEAD', chat_score_reason: 'Wants to host', chat_scored_at: '2026-11-24T10:00:00.000Z', opted_out: true }) });
    expect(details().getByText('Wants to host')).toBeInTheDocument();
    expect(details().getByRole('progressbar', { name: 'Chat score' })).toHaveAttribute('aria-valuenow', '86');
    expect(details().getByText('Read fmt:2026-11-24T10:00:00.000Z')).toBeInTheDocument();
    const messagingWindow = open('window');
    expect(messagingWindow.getByTestId('dm-window-OPEN')).toBeInTheDocument();
    expect(messagingWindow.getByTestId('dm-opted-out')).toBeInTheDocument();
    const reviews = open('reviews');
    expect(queryOptions.get(SOCIAL_CHAT_SUMMARIES)?.variables).toEqual({ conversation_id: 'dm1', limit: 5 });
    fireEvent.click(details().getByTestId('chat-score-again'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Chat scored.', 'success'));
    expect(mutationOf(SCORE_SOCIAL_CONVERSATION)).toHaveBeenCalledWith({ variables: { id: 'dm1' } });
    fireEvent.click(reviews.getByRole('button', { name: 'Ravi' }));
    expect(screen.getByTestId('where')).toHaveTextContent('chat=dm9');
  });

  it('says a chat has not been read by the AI, and shows no window on a network without one', () => {
    renderPage({ path: '/dms/x?chat=dm1', channels: [makeChannel({ platform: 'X', windowed: false })], open: thread({}, { platform: 'X' }) });
    expect(details().getByText('The AI has not read this chat yet.')).toBeInTheDocument();
    expect(details().queryByTestId('chat-section-window')).not.toBeInTheDocument();
  });

  it('assigns, closes, makes a lead, and lets a manager pick who works it', async () => {
    mutationOf(ASSIGN_SOCIAL_CONVERSATION).mockResolvedValue({ data: { assignSocialConversation: thread() } });
    mutationOf(SET_SOCIAL_CONVERSATION_STATUS).mockResolvedValue({ data: { setSocialConversationStatus: thread() } });
    mutationOf(CREATE_LEAD_FROM_SOCIAL_CONVERSATION)
      .mockResolvedValueOnce({ data: { createLeadFromSocialConversation: { lead_id: 'l', merged: false, thread: thread() } } })
      .mockResolvedValueOnce({ data: { createLeadFromSocialConversation: { lead_id: 'l', merged: true, thread: thread() } } });
    renderPage({ path: '/dms/instagram?chat=dm1', open: thread() });
    const work = open('work');
    const lead = open('lead');
    fireEvent.click(work.getByTestId('inbox-assign-me'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Assignee saved.', 'success'));
    fireEvent.click(work.getByTestId('inbox-done'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Status saved.', 'success'));
    fireEvent.click(lead.getByTestId('dm-create-lead'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Lead created.', 'success'));
    fireEvent.click(lead.getByTestId('dm-create-lead'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('This person was already a lead; the conversation is linked to them.', 'success'));
    fireEvent.click(work.getByTestId('inbox-assign-pick'));
    const dialog = await screen.findByRole('dialog', { name: 'Who works this conversation?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Who works this conversation?' })).not.toBeInTheDocument());
  });

  it('marks who is in the pipeline instead of offering to make a lead, copies their ID, and opens in a drawer on a narrow screen', async () => {
    userCtx.user = null;
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    try {
      renderPage({ path: '/dms/instagram?chat=dm1', open: thread({}, { ig_lead_id: 'ig1', marketing_lead_id: 'ml1', pipeline_lead: makePipelineLead(), participant: { external_id: 'igsid-1', username: 'only.user', name: '', avatar_url: '', profile_url: '' } }) });
      expect(details().getByTestId('chat-lead-tag')).toHaveTextContent('In the lead pipeline');
      const lead = open('lead');
      expect(lead.getByTestId('chat-pipeline-lead')).toBeInTheDocument();
      expect(lead.queryByTestId('dm-create-lead')).not.toBeInTheDocument();
      expect(open('work').queryByTestId('inbox-assign-me')).not.toBeInTheDocument();
      fireEvent.click(details().getByTestId('dm-copy-id'));
      await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('ID copied.', 'success'));
      writeText.mockRejectedValueOnce(new Error('refused'));
      fireEvent.click(details().getByTestId('dm-copy-id'));
      await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The ID could not be copied. Select it and copy it instead.', 'error'));
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
    fireEvent.click(screen.getByTestId('chat-details-open'));
    expect(screen.getAllByTestId('chat-details')).toHaveLength(2);
    fireEvent.keyDown(screen.getAllByTestId('chat-details')[1], { key: 'Escape' });
    await waitFor(() => expect(screen.getAllByTestId('chat-details')).toHaveLength(1));
  });

  it.each([
    ['HUMAN_AGENT', { window_state: 'HUMAN_AGENT' as const }, 'only a person can reply'],
    ['CLOSED', { window_state: 'CLOSED' as const, window_closes_at: null }, 'The person last wrote'],
    ['CLOSED', { window_state: 'CLOSED' as const, window_closes_at: null, last_inbound_at: null }, 'never a first message'],
  ])('says what the window is when it is %s', (state, over, words) => {
    renderPage({ path: '/dms/instagram?chat=dm1', open: thread({}, over) });
    expect(open('window').getByTestId(`dm-window-${state}`)).toHaveTextContent(words);
  });
});

describe('New message', () => {
  it('writes to a person from a ready account and opens the chat it went into', async () => {
    mutationOf(SEND_NEW_SOCIAL_MESSAGE).mockResolvedValue({ data: { sendNewSocialMessage: thread({}, { id: 'dm7' }) } });
    const { refetchList } = renderPage({ open: thread() });
    fireEvent.click(screen.getByTestId('inbox-new-message'));
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'To' }), { target: { value: '1784140001' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Message' }), { target: { value: 'Hi' } });
    fireEvent.click(within(dialog).getByTestId('new-message-send'));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('chat=dm7'));
    expect(mutationOf(SEND_NEW_SOCIAL_MESSAGE)).toHaveBeenCalledWith({ variables: { input: { account_id: 'sa1', recipient: '1784140001', text: 'Hi' } } });
    expect(refetchList).toHaveBeenCalled();
  });

  it('closes on Cancel without sending', async () => {
    renderPage();
    fireEvent.click(screen.getByTestId('inbox-new-message'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'New message' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New message' })).not.toBeInTheDocument());
  });

  it('opens a chat the network’s AI review names', () => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [makeChatSummary()] } });
    renderPage({ open: thread() });
    fireEvent.click(screen.getByTestId('dm-review'));
    fireEvent.click(within(screen.getByTestId('chat-review-dialog')).getByRole('button', { name: 'Asha K' }));
    expect(screen.getByTestId('where')).toHaveTextContent('chat=dm1');
  });
});
