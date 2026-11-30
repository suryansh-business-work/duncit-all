import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../mocks/reel-apollo-mock';
import { makeChatSummary } from '../mocks';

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
const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), downloadTextFile: download }));

import ChatTools from '../../src/pages/direct-messages/ChatTools';
import { CREATE_SOCIAL_CHAT_SUMMARY, EXPORT_SOCIAL_CHATS, SOCIAL_CHAT_SUMMARIES } from '../../src/pages/direct-messages/queries';

const FILE = { filename: 'chats.csv', mime_type: 'text/csv', content: 'a,b', conversations: 2, messages: 9, truncated: false };

const renderTools = () => {
  const onOpenChat = vi.fn();
  renderWithProviders(<ChatTools scope={{ platform: 'INSTAGRAM' }} onOpenChat={onOpenChat} />);
  return onOpenChat;
};

beforeEach(() => {
  resetApollo();
  vi.clearAllMocks();
});

describe('Export', () => {
  const openExport = () => {
    renderTools();
    fireEvent.click(screen.getByTestId('dm-export'));
    return screen.getByTestId('chat-export-dialog');
  };

  it('downloads the file the server made of the last 30 days, and says how much is in it', async () => {
    mutationOf(EXPORT_SOCIAL_CHATS).mockResolvedValue({ data: { exportSocialChats: FILE } });
    const dialog = openExport();
    expect(within(dialog).getByText(/Every export is logged with your name/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('chat-export-submit'));
    await waitFor(() => expect(download).toHaveBeenCalledWith('a,b', 'chats.csv', 'text/csv'));
    expect(mutationOf(EXPORT_SOCIAL_CHATS)).toHaveBeenCalledWith({ variables: { input: { platform: 'INSTAGRAM', period: 'LAST_30_DAYS', format: 'CSV' } } });
    expect(dialogsMock.notify).toHaveBeenCalledWith('9 messages from 2 chats downloaded.', 'success');
    await waitFor(() => expect(screen.queryByTestId('chat-export-dialog')).not.toBeInTheDocument());
  });

  it('warns when only the latest messages fit in the file', async () => {
    mutationOf(EXPORT_SOCIAL_CHATS).mockResolvedValue({ data: { exportSocialChats: { ...FILE, truncated: true } } });
    fireEvent.click(within(openExport()).getByTestId('chat-export-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('The latest 9 messages from 2 chats downloaded. Pick fewer days for the rest.', 'warning'));
  });

  it('keeps the dialog open with the server’s refusal, or when it sent no file', async () => {
    mutationOf(EXPORT_SOCIAL_CHATS).mockRejectedValueOnce(new Error('There are no messages to export for these dates.')).mockResolvedValueOnce({ data: null });
    const dialog = openExport();
    fireEvent.click(within(dialog).getByTestId('chat-export-submit'));
    expect(await within(dialog).findByText('There are no messages to export for these dates.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('chat-export-submit'));
    expect(await within(dialog).findByText('The server sent no file. Try again.')).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('chat-export-dialog')).not.toBeInTheDocument());
  });
});

describe('AI review', () => {
  const openReview = () => {
    const onOpenChat = renderTools();
    fireEvent.click(screen.getByTestId('dm-review'));
    return { dialog: screen.getByTestId('chat-review-dialog'), onOpenChat };
  };

  it('asks the AI for today’s review of these chats, then reads the kept ones again', async () => {
    const refetch = answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [] } });
    const { dialog } = openReview();
    expect(within(dialog).getByText('No reviews yet.')).toBeInTheDocument();
    expect(queryOptions.get(SOCIAL_CHAT_SUMMARIES)?.variables).toEqual({ platform: 'INSTAGRAM', limit: 5 });
    fireEvent.click(within(dialog).getByTestId('chat-review-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Review ready.', 'success'));
    expect(mutationOf(CREATE_SOCIAL_CHAT_SUMMARY)).toHaveBeenCalledWith({ variables: { input: { platform: 'INSTAGRAM', period: 'TODAY' } } });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows a kept review in full and opens a chat it names, closing the dialog', async () => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [makeChatSummary()] } });
    const { dialog, onOpenChat } = openReview();
    const summary = within(dialog).getByTestId('chat-summary-sum1');
    expect(summary).toHaveTextContent('Today · 9 messages in 2 chats · Dee Em · fmt:2026-11-30T10:00:00.000Z');
    for (const words of ['People asked about Sunday.', 'Two want to host', 'Is it open to beginners?', 'Late reply', 'Call Asha', 'Post the slots']) expect(summary).toHaveTextContent(words);
    expect(summary).toHaveTextContent('Asha K: Wants to host');
    fireEvent.click(within(summary).getByRole('button', { name: 'Asha K' }));
    expect(onOpenChat).toHaveBeenCalledWith('dm1', makeChatSummary());
    await waitFor(() => expect(screen.queryByTestId('chat-review-dialog')).not.toBeInTheDocument());
  });

  it('leaves out the parts a review has nothing for', () => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [makeChatSummary({ highlights: [], questions: [], complaints: [], hot_chats: [], follow_ups: [], tomorrow_plan: [] })] } });
    const { dialog } = openReview();
    expect(within(dialog).queryAllByRole('heading', { level: 3 })).toEqual([]);
  });

  it('shows it is loading, says when the reviews cannot be read or made, and closes', async () => {
    answerQuery(SOCIAL_CHAT_SUMMARIES, { loading: true, error: new Error('Reviews down') });
    mutationOf(CREATE_SOCIAL_CHAT_SUMMARY).mockRejectedValue(new Error('There are no messages to review for these dates.'));
    const { dialog } = openReview();
    expect(within(dialog).getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    expect(within(dialog).getByText('Reviews down')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('chat-review-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('There are no messages to review for these dates.', 'error'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('chat-review-dialog')).not.toBeInTheDocument());
  });
});
