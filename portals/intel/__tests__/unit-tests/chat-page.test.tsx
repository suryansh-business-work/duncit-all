import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useTheme } from '@mui/material/styles';
import { Route } from 'react-router';
import { ChatThemeContext, SAVE_CHAT_THEME, useChatBubble, type ChatTheme } from '@duncit/shell';
import { liveStore } from '../../src/components/ChatStream';
import { INTEL_COUNTS, INTEL_SEND, INTEL_THREAD } from '../../src/graphql/chat';
import ChatPage from '../../src/pages/chat';
import { bootstrap, chatTheme, renderWithProviders } from '../testkit';

const boot = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../src/components/IntelBootstrap', () => ({ useBootstrap: () => ({ data: boot.value, loading: false, error: null, refetch: vi.fn() }) }));
vi.mock('../../src/pages/chat/composer/MicButton', () => ({ default: () => null }));
const notify = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify }));

const now = new Date().toISOString();
const conversation = { __typename: 'IntelConversation', id: 'c1', title: 'Pod revenue', pinned: false, archived: false, model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [], message_count: 2, last_message_at: now, created_at: now, updated_at: now };
const msg = (id: string, role: string, content: string, status = 'COMPLETE') => ({ __typename: 'IntelMessage', id, conversation_id: 'c1', role, content, status, model: 'gpt-4o', error_code: null, error_message: null, edited: false, approval_ids: [], attachments: [], created_at: now, citations: [], tool_calls: [] });
const counts = { request: { query: INTEL_COUNTS }, result: { data: { intelConversationCounts: { __typename: 'IntelConversationCounts', recent: 1, pinned: 0, archived: 0, all: 1 } } }, maxUsageCount: 5 };
const routes = (
  <>
    <Route path="/" element={<ChatPage />} />
    <Route path="/c/:conversationId" element={<ChatPage />} />
  </>
);

beforeEach(() => {
  boot.value = bootstrap();
  liveStore.reset();
  notify.mockClear();
});

describe('ChatPage', () => {
  it('starts on the start screen and sends the first question with the composer settings, then opens the new conversation', async () => {
    const send = {
      request: { query: INTEL_SEND, variables: { input: { model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [], message: 'How did pods do?', conversation_id: null } } },
      result: { data: { intelSend: { __typename: 'IntelSendResult', conversation_id: 'c1', user_message_id: 'u1', assistant_message_id: 'a1' } } },
    };
    const thread = { request: { query: INTEL_THREAD, variables: { id: 'c1' } }, result: { data: { intelConversation: conversation, intelMessages: [msg('u1', 'USER', 'How did pods do?'), msg('a1', 'ASSISTANT', '', 'STREAMING')] } }, maxUsageCount: 5 };
    renderWithProviders(<></>, { mocks: [send, counts, thread, chatTheme()], routes });
    expect(screen.getByText('intel.start.heading')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'intel.composer.placeholder' }), { target: { value: 'How did pods do?' } });
    fireEvent.click(screen.getByRole('button', { name: 'intel.composer.send' }));
    expect(await screen.findByRole('heading', { name: 'Pod revenue' }, { timeout: 15_000 })).toBeInTheDocument();
    act(() => liveStore.delta('a1', 'Pods grew 12%'));
    expect(await screen.findByText('Pods grew 12%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'intel.composer.stop' })).toBeInTheDocument();
  });

  it('opens an existing conversation with its messages and lets the last answer be regenerated', async () => {
    const thread = { request: { query: INTEL_THREAD, variables: { id: 'c1' } }, result: { data: { intelConversation: conversation, intelMessages: [msg('u1', 'USER', 'Q'), msg('a1', 'ASSISTANT', 'An answer')] } }, maxUsageCount: 5 };
    const regenerate = { request: { query: INTEL_SEND, variables: { input: { model: 'gpt-4o', effort: '', environment: 'STAGING', sources: [], regenerate: true, conversation_id: 'c1' } } }, result: { data: { intelSend: { __typename: 'IntelSendResult', conversation_id: 'c1', user_message_id: 'u1', assistant_message_id: 'a2' } } } };
    renderWithProviders(<></>, { mocks: [thread, regenerate, counts, chatTheme()], initialEntries: ['/c/c1'], routes });
    expect(await screen.findByText('An answer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'intel.chat.regenerate' }));
    await waitFor(() => expect(screen.getByText('An answer')).toBeInTheDocument());
  });

  it('shows a retry when the conversation cannot be loaded', async () => {
    const failing = { request: { query: INTEL_THREAD, variables: { id: 'gone' } }, error: new Error('Conversation not found') };
    renderWithProviders(<></>, { mocks: [failing, chatTheme()], initialEntries: ['/c/gone'], routes });
    expect(await screen.findByText('intel.chat.loadFailed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'intel.common.retry' })).toBeInTheDocument();
  });
});

describe('the look of one’s own messages', () => {
  /** The fill and ink a theme gives on this page, for the question that should wear it. */
  function Swatch({ theme }: Readonly<{ theme: ChatTheme }>) {
    const { bgcolor, color } = useChatBubble()(useTheme());
    return <div data-testid={`look-${theme}`} style={{ backgroundColor: bgcolor, color }} />;
  }
  const look = (element: Element | null) => {
    if (!element) throw new Error('No bubble.');
    const { backgroundColor, color } = getComputedStyle(element);
    return { backgroundColor, color };
  };
  const swatch = (theme: ChatTheme) => look(screen.getByTestId(`look-${theme}`));
  const question = () => look(screen.getByText('How did pods do?').closest('.MuiPaper-root'));

  const themed = (
    <Route
      path="/c/:conversationId"
      element={
        <>
          {(['SOFT', 'GREEN', 'BRAND'] as const).map((theme) => (
            <ChatThemeContext key={theme} value={theme}>
              <Swatch theme={theme} />
            </ChatThemeContext>
          ))}
          <ChatPage />
        </>
      }
    />
  );
  const thread = { request: { query: INTEL_THREAD, variables: { id: 'c1' } }, result: { data: { intelConversation: conversation, intelMessages: [msg('u1', 'USER', 'How did pods do?'), msg('a1', 'ASSISTANT', 'An answer')] } }, maxUsageCount: 5 };
  const pickBrand = () => {
    fireEvent.click(screen.getByTestId('chat-settings'));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'shell.chatTheme.brand' }));
  };

  it('has its settings button on the start screen', () => {
    renderWithProviders(<></>, { mocks: [chatTheme()], routes });
    expect(screen.getByText('intel.start.heading')).toBeInTheDocument();
    expect(screen.getAllByTestId('chat-settings')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'shell.chatTheme.settings' })).toBe(screen.getByTestId('chat-settings'));
  });

  it('has it in a conversation too, beside New chat, and shows the question in the theme the server keeps', async () => {
    renderWithProviders(<></>, { mocks: [thread, chatTheme('GREEN')], initialEntries: ['/c/c1'], routes: themed });
    expect(await screen.findByText('An answer')).toBeInTheDocument();
    expect(screen.getAllByTestId('chat-settings')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'intel.chat.newChat' })).toBeInTheDocument();
    await waitFor(() => expect(question()).toEqual(swatch('GREEN')));
    expect(swatch('GREEN')).not.toEqual(swatch('SOFT'));
  });

  it('changes the question’s bubble at once and saves the pick', async () => {
    const save = { request: { query: SAVE_CHAT_THEME, variables: { theme: 'BRAND' } }, result: { data: { saveChatTheme: 'BRAND' } } };
    renderWithProviders(<></>, { mocks: [thread, chatTheme(), save], initialEntries: ['/c/c1'], routes: themed });
    expect(await screen.findByText('An answer')).toBeInTheDocument();
    expect(question()).toEqual(swatch('SOFT'));
    pickBrand();
    expect(question()).toEqual(swatch('BRAND'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('shell.chatTheme.saved', 'success'));
  });

  it('steps back when the pick could not be saved, and says why', async () => {
    const refused = { request: { query: SAVE_CHAT_THEME, variables: { theme: 'BRAND' } }, error: new Error('Not saved') };
    renderWithProviders(<></>, { mocks: [thread, chatTheme(), refused], initialEntries: ['/c/c1'], routes: themed });
    expect(await screen.findByText('An answer')).toBeInTheDocument();
    pickBrand();
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Not saved', 'error'));
    expect(question()).toEqual(swatch('SOFT'));
  });
});
