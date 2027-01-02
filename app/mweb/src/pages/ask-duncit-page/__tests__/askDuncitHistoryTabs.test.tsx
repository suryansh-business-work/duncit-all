import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DuncitLocalizationProvider } from '@duncit/app-settings';
import { ConfirmProvider } from '@duncit/dialogs';
import { fallbackT } from '../../../i18n/fallback';
import HistoryDrawer from '../HistoryDrawer';
import { ASK_DUNCIT_CONVERSATIONS, ASK_DUNCIT_MEMORY, DELETE_ASK_DUNCIT_CONVERSATION, FORGET_ASK_DUNCIT_FACT } from '../queries';

/** The history screen: its two tabs, opening and deleting a chat, older pages and forgetting a fact. */
const notify = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('../../../components/notify', () => ({ notifyError: notify.error }));

const chat = (id: string, title: string) => ({ id, title, role_key: 'USER', status: 'OPEN', last_message_at: `2026-12-0${id.slice(1)}T10:00:00.000Z` });
const conversations = (items: ReturnType<typeof chat>[], has_more = false) => ({ data: { askDuncitConversations: { items, has_more } } });

const listMock = (items: ReturnType<typeof chat>[], has_more = false) => ({
  request: { query: ASK_DUNCIT_CONVERSATIONS, variables: (v: { before?: string }) => !v.before },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: conversations(items, has_more),
});
const olderMock = (result: object) => ({ request: { query: ASK_DUNCIT_CONVERSATIONS, variables: (v: { before?: string }) => Boolean(v.before) }, ...result });
const memoryMock = (facts: Array<{ id: string; text: string }>) => ({
  request: { query: ASK_DUNCIT_MEMORY },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { askDuncitMemory: facts } },
});

function Where() {
  const { pathname } = useLocation();
  return <p data-testid="where">{pathname}</p>;
}

const onClose = vi.fn();

function show(mocks: unknown[], { activeId = null, showMemory = true }: { activeId?: string | null; showMemory?: boolean } = {}) {
  render(
    <MockedProvider mocks={mocks as never}>
      <MemoryRouter initialEntries={['/ask-duncit/c1']}>
        <DuncitLocalizationProvider>
          <ConfirmProvider>
            <HistoryDrawer open activeId={activeId} showMemory={showMemory} onClose={onClose} />
            <Routes>
              <Route path="*" element={<Where />} />
            </Routes>
          </ConfirmProvider>
        </DuncitLocalizationProvider>
      </MemoryRouter>
    </MockedProvider>,
  );
}

const confirmDelete = async () => {
  const dialogs = await screen.findAllByRole('dialog');
  fireEvent.click(within(dialogs[dialogs.length - 1]).getByRole('button', { name: fallbackT('askDuncit.history.delete') }));
};
const deleteButton = () => screen.getAllByRole('button', { name: fallbackT('askDuncit.history.delete'), hidden: true })[0];

beforeEach(() => vi.clearAllMocks());

describe('the history tabs', () => {
  it('counts both lists, shows one at a time and forgets a fact', async () => {
    const forgotten = vi.fn(() => ({ data: { forgetAskDuncitFact: true } }));
    show([
      listMock([chat('c1', 'Yoga plan'), chat('c2', 'Wallet help')], true),
      memoryMock([{ id: 'f1', text: 'Likes mornings' }]),
      { request: { query: FORGET_ASK_DUNCIT_FACT, variables: { id: 'f1' } }, result: forgotten },
    ]);
    expect(await screen.findByRole('tab', { name: `${fallbackT('askDuncit.history.chatsTab')} 2+` })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(await screen.findByRole('tab', { name: `${fallbackT('askDuncit.history.memoryTab')} 1` }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Likes mornings');
    expect(screen.queryByText('Yoga plan')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.memory.forget') }));
    await waitFor(() => expect(forgotten).toHaveBeenCalled());
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('says when nothing is remembered yet, and when forgetting fails', async () => {
    show([listMock([]), memoryMock([])]);
    fireEvent.click(await screen.findByRole('tab', { name: `${fallbackT('askDuncit.history.memoryTab')} 0` }));
    expect(screen.getByText(fallbackT('askDuncit.memory.empty'))).toBeInTheDocument();
  });

  it('reports a fact it could not forget', async () => {
    show([listMock([]), memoryMock([{ id: 'f1', text: 'Likes mornings' }])]);
    fireEvent.click(await screen.findByRole('tab', { name: `${fallbackT('askDuncit.history.memoryTab')} 1` }));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.memory.forget') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL')));
  });

  it('is just the chats when the person has no memory', async () => {
    show([listMock([])], { showMemory: false });
    expect(await screen.findByText(fallbackT('askDuncit.history.empty'))).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('closes from the back button', async () => {
    show([listMock([]), memoryMock([])]);
    fireEvent.click(await screen.findByRole('button', { name: fallbackT('mweb.common.back') }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the chats', () => {
  it('marks the open one and goes to the one tapped', async () => {
    show([listMock([chat('c1', 'Yoga plan'), chat('c2', ''), ]), memoryMock([])], { activeId: 'c1' });
    expect((await screen.findByText('Yoga plan')).closest('button')).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByText(fallbackT('askDuncit.history.untitled')));
    expect(screen.getByTestId('where')).toHaveTextContent('/ask-duncit/c2');
    expect(onClose).toHaveBeenCalled();
  });

  it('deletes after a yes, and leaves the chat that was open', async () => {
    const removed = vi.fn(() => ({ data: { deleteAskDuncitConversation: true } }));
    show([listMock([chat('c1', 'Yoga plan')]), memoryMock([]), { request: { query: DELETE_ASK_DUNCIT_CONVERSATION, variables: { id: 'c1' } }, result: removed }], { activeId: 'c1' });
    await screen.findByText('Yoga plan');
    fireEvent.click(deleteButton());
    await confirmDelete();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/ask-duncit$/));
    expect(removed).toHaveBeenCalled();
  });

  it('keeps the chat and says so when it could not be deleted', async () => {
    show([listMock([chat('c1', 'Yoga plan')]), memoryMock([])]);
    await screen.findByText('Yoga plan');
    fireEvent.click(deleteButton());
    await confirmDelete();
    await waitFor(() => expect(notify.error).toHaveBeenCalled());
    expect(screen.getByTestId('where')).toHaveTextContent('/ask-duncit/c1');
  });

  it('adds the older page under the ones shown', async () => {
    show([listMock([chat('c2', 'Newer')], true), olderMock({ result: conversations([chat('c1', 'Older')]) }), memoryMock([])]);
    fireEvent.click(await screen.findByRole('button', { name: fallbackT('askDuncit.history.more') }));
    expect(await screen.findByText('Older')).toBeInTheDocument();
    expect(screen.getByText('Newer')).toBeInTheDocument();
  });

  it('lists each older chat once when “Show more” is tapped twice', async () => {
    const older = { delay: 10, result: conversations([chat('c1', 'Older')]) };
    show([listMock([chat('c2', 'Newer')], true), olderMock(older), olderMock(older), memoryMock([])]);
    const more = await screen.findByRole('button', { name: fallbackT('askDuncit.history.more') });
    fireEvent.click(more);
    fireEvent.click(more);
    await waitFor(() => expect(screen.queryByRole('button', { name: fallbackT('askDuncit.history.more') })).not.toBeInTheDocument());
    // Both answers have landed well within this.
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
    expect(screen.getAllByText('Older')).toHaveLength(1);
  });

  it('says when the older page could not be read', async () => {
    show([listMock([chat('c2', 'Newer')], true), olderMock({ error: new Error('offline') }), memoryMock([])]);
    fireEvent.click(await screen.findByRole('button', { name: fallbackT('askDuncit.history.more') }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(fallbackT('askDuncit.errors.INTERNAL')));
  });
});
