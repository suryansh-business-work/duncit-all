import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { emptyThread } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import type { Message } from '../queries';

/** The page around the conversation: what it shows before, during and after a chat, and where each tap goes. */
const hook = vi.hoisted(() => ({ ai: {} as Record<string, unknown>, voice: {} as Record<string, unknown> }));
vi.mock('../useAskDuncit', () => ({ useAskDuncit: () => hook.ai }));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: { first_name: 'Asha' } }) }));
vi.mock('@duncit/user-context', async (original) => ({ ...(await original<object>()), useAiSwitchedOff: () => false }));
vi.mock('../useVoice', () => ({ useVoice: () => hook.voice }));
vi.mock('../../../utils/imagekit', () => ({ useImagekitUpload: () => ({ upload: vi.fn(), uploading: false }) }));
vi.mock('../../../utils/uploadLimits', () => ({ useAttachmentGate: () => () => null }));
vi.mock('../HistoryDrawer', () => ({ default: ({ open }: { open: boolean }) => (open ? <div data-testid="history" /> : null) }));
vi.mock('../HandoverDialog', () => ({ default: ({ open }: { open: boolean }) => (open ? <div data-testid="handover" /> : null) }));

import AskDuncitPage from '../index';

const message = (over: Partial<Message> = {}): Message => ({
  id: 'm1',
  role: 'assistant',
  content: 'Three pods are near you',
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

const bootstrap = (over: Record<string, unknown> = {}) => ({
  available: true,
  unavailable_reason: null,
  role_key: 'MEMBER',
  features: { voice: true, uploads: true, memory: true, proactive_alerts: true, rollback: true, handover: true, chat_history: true },
  suggestions: [{ id: 's1', label_key: '', label: 'Find pods near me' }],
  alerts: [],
  limits: { max_input_chars: 500, max_attachments: 2, max_attachment_mb: 5 },
  ...over,
});

const calls = {
  send: vi.fn(),
  loadOlder: vi.fn(),
  decide: vi.fn(),
  rollback: vi.fn(),
  rate: vi.fn(),
  retryBootstrap: vi.fn(),
  newConversation: vi.fn(),
  stop: vi.fn(),
  handover: vi.fn(),
  speak: vi.fn(),
};

function show(over: Record<string, unknown> = {}, messages: Message[] = [], streamingId: string | null = null, conversationId: string | null = messages.length ? 'c1' : null, phase: 'IDLE' | 'LISTENING' = 'IDLE') {
  hook.ai = {
    ...calls,
    bootstrap: bootstrap(),
    bootstrapLoading: false,
    bootstrapError: undefined,
    thread: { ...emptyThread(conversationId), messages, streamingId },
    loading: false,
    loadError: false,
    sending: false,
    handingOver: false,
    ...over,
  };
  hook.voice = { speak: calls.speak, speakingId: null, dictation: { phase, levels: [], start: vi.fn(), stop: vi.fn(), cancel: vi.fn() } };
  return render(
    <MemoryRouter>
      <AskDuncitPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(undefined);
});

describe('before a chat', () => {
  it('waits for who the assistant is for', () => {
    show({ bootstrap: undefined, bootstrapLoading: true });
    expect(screen.getByLabelText(fallbackT('askDuncit.loading'))).toBeInTheDocument();
    expect(screen.queryByTestId('ask-duncit-page')).not.toBeInTheDocument();
    // With no app header or bottom bar, the wait still has a way out.
    expect(screen.getByTestId('ask-duncit-back')).toBeInTheDocument();
  });

  it('offers to try again when that failed', () => {
    show({ bootstrap: undefined, bootstrapError: new Error('offline') });
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.retry') }));
    expect(calls.retryBootstrap).toHaveBeenCalledTimes(1);
  });

  it.each(['USER_BLOCKED', 'USER_SUSPENDED'] as const)('says why there is no chat for this person: %s', (reason) => {
    show({ bootstrap: bootstrap({ available: false, unavailable_reason: reason }) });
    expect(screen.getByTestId('ask-duncit-unavailable')).toHaveTextContent(fallbackT(`askDuncit.unavailable.${reason}`));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('asks a suggestion that is tapped', () => {
    show();
    fireEvent.click(within(screen.getByRole('log')).getByTestId('ask-duncit-suggestion-s1'));
    expect(calls.send).toHaveBeenCalledWith('Find pods near me', []);
  });

  it('asks the follow-up of an alert, coloured by how serious it is', () => {
    const alert = (id: string, severity: string) => ({ id, severity, label_key: 'askDuncit.title', params: [], prompt_key: 'askDuncit.title' });
    show({ bootstrap: bootstrap({ alerts: [alert('a', 'CRITICAL'), alert('b', 'NEW_KIND')] }) });
    const [critical, unknown] = screen.getAllByRole('alert');
    expect(critical.className).toContain('colorError');
    expect(unknown.className).toContain('colorInfo');
    fireEvent.click(within(critical).getByRole('button', { name: fallbackT('askDuncit.alerts.ask') }));
    expect(calls.send).toHaveBeenCalledWith(fallbackT('askDuncit.title'), []);
  });
});

describe('the opening screen', () => {
  it('has the orb hear the person while the microphone listens', () => {
    show({}, [], null, null, 'LISTENING');
    expect(screen.getByTestId('ask-duncit-orb')).toHaveAttribute('data-orb-state', 'listen');
  });

  it('greets the person by name and describes each question', () => {
    show({ bootstrap: bootstrap({ suggestions: [{ id: 's2', label_key: 'askDuncit.suggestions.findPodsNearMe', label: null }] }) });
    expect(screen.getByText(fallbackT('askDuncit.empty.greeting').replace('{name}', 'Asha'))).toBeInTheDocument();
    const card = screen.getByTestId('ask-duncit-suggestion-s2');
    expect(card).toHaveTextContent(fallbackT('askDuncit.suggestions.findPodsNearMe'));
    expect(card).toHaveTextContent(fallbackT('askDuncit.suggestionHints.findPodsNearMe'));
  });
});

describe('in a chat', () => {
  const question = message({ id: 'q1', role: 'user', content: 'Pods near me?', attachments: [{ url: 'https://ik.test/a.png', kind: 'IMAGE', name: 'a.png' }] });

  it('moves the suggestions under the answer, and takes them away while one is being written', () => {
    const { unmount } = show({}, [question, message()]);
    expect(within(screen.getByRole('log')).queryByTestId('ask-duncit-suggestion-s1')).not.toBeInTheDocument();
    expect(screen.getByTestId('ask-duncit-suggestion-s1')).toBeInTheDocument();
    unmount();
    show({}, [question, message({ status: 'STREAMING', content: '' })], 'm1');
    expect(screen.queryByTestId('ask-duncit-suggestion-s1')).not.toBeInTheDocument();
    expect(screen.getByText(fallbackT('askDuncit.thinking'))).toBeInTheDocument();
  });

  it('shows what was attached, what went wrong and what was stopped', () => {
    const failed = message({ id: 'm2', status: 'FAILED', content: '', error_code: 'NETWORK' });
    const stopped = message({ id: 'm3', status: 'STOPPED', content: 'Half of it', knowledge_refs: [{ id: 'k', title: 'Refunds' }] });
    show({}, [question, failed, stopped]);
    expect(screen.getByText('a.png')).toBeInTheDocument();
    expect(screen.getByText(fallbackT('askDuncit.stopped'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
    expect(screen.getByText(/Refunds/)).toBeInTheDocument();
  });

  it('rates an answer, reads it aloud and decides a change, each on its own message', () => {
    const action = { id: 'a1', tool: 'pods_follow_pod', tool_title: 'Follow pod', risk: 'WRITE', args_preview: '{}', status: 'PENDING', error_message: '', can_rollback: false, expires_at: new Date(Date.now() + 60_000).toISOString() };
    const undone = { ...action, id: 'a2', status: 'EXECUTED', can_rollback: true };
    show({}, [question, message({ actions: [action, undone] as Message['actions'] })]);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.feedback.up') }));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.readAloud') }));
    fireEvent.click(screen.getByTestId('ask-duncit-approve'));
    fireEvent.click(screen.getByTestId('ask-duncit-undo'));
    expect(calls.rate).toHaveBeenCalledWith('m1', 'UP');
    expect(calls.speak).toHaveBeenCalledWith('m1', 'Three pods are near you');
    expect(calls.decide).toHaveBeenCalledWith('a1', true);
    expect(calls.rollback).toHaveBeenCalledWith('a2');
  });

  it('opens the history and the hand-over from the title bar, and starts a new chat', () => {
    show({}, [question, message()]);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.handover.open') }));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.history.open') }));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.newChat') }));
    expect(screen.getByTestId('handover')).toBeInTheDocument();
    expect(screen.getByTestId('history')).toBeInTheDocument();
    expect(calls.newConversation).toHaveBeenCalledTimes(1);
  });

  it('asks for the page above when the reader is at the top and there is one', () => {
    show({ thread: { ...emptyThread('c1'), messages: [question, message()], hasMore: true } });
    fireEvent.scroll(screen.getByTestId('ask-duncit-messages'));
    expect(calls.loadOlder).toHaveBeenCalled();
  });

  it('says a conversation could not be read, and shows one still loading as that and not as empty', () => {
    const { unmount } = show({ loadError: true }, [question, message()]);
    expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('askDuncit.errors.INTERNAL'));
    unmount();
    show({ loading: true });
    expect(screen.getByLabelText(fallbackT('askDuncit.loadingOlder'))).toBeInTheDocument();
    expect(within(screen.getByRole('log')).queryByTestId('ask-duncit-suggestion-s1')).not.toBeInTheDocument();
  });
});
