import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ConfirmProvider } from '@duncit/dialogs';
import AskAiLauncher from '../../../src/components/AskAiLauncher';
import { LANGUAGE_STORAGE_KEY } from '../../../src/lib/useLearningLanguage';
import { cssFrom } from '../helpers/css';
import { renderScreen, sentNamed, type SentOperation } from '../helpers/render';

const NO_CHAT = { learningAiThread: null };

const answered = {
  learningAiThread: {
    __typename: 'LearningAiThread',
    thread_id: 'th1',
    portal: null,
    tutorial_id: null,
    messages: [
      {
        __typename: 'LearningAiMessage',
        id: 'm1',
        role: 'assistant',
        content: 'Press Call to dial the lead.',
        follow_ups: [],
        used_watched_only: true,
        created_at: '2026-12-24T10:00:00.000Z',
        sources: [
          { __typename: 'LearningAiSource', tutorial_id: 'vid7', title: 'Making a call', portal: 'crm', start_sec: 65, snippet: 'Press Call', watched: true },
        ],
      },
    ],
  },
};

const mount = (route: string, answers: Parameters<typeof renderScreen>[1] = { LearningAiThread: NO_CHAT }, sent: SentOperation[] = []) =>
  renderScreen(
    <ConfirmProvider>
      <AskAiLauncher />
    </ConfirmProvider>,
    answers,
    route,
    sent,
  );

const openButton = () => screen.getByRole('button', { name: 'Ask AI' });

describe('AskAiLauncher', () => {
  it('shows an Ask AI button and mounts no chat until it is pressed', () => {
    const sent: SentOperation[] = [];
    mount('/', undefined, sent);

    expect(openButton()).toBeTruthy();
    expect(screen.queryByTestId('learning-ask')).toBeNull();
    expect(sentNamed(sent, 'LearningAiThread')).toHaveLength(0);
  });

  it('opens the chat in a drawer with the cursor in the box, asking about every video away from a console', async () => {
    const sent: SentOperation[] = [];
    mount('/', undefined, sent);
    fireEvent.click(openButton());

    expect(await screen.findByTestId('learning-ask')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Ask a question' })).toBe(document.activeElement));
    expect(sentNamed(sent, 'LearningAiThread')[0].variables).toMatchObject({ portal: null });
  });

  it('asks about the console whose page is open, on a playlist too', async () => {
    const sent: SentOperation[] = [];
    mount('/p/crm/list/calling-basics', undefined, sent);
    fireEvent.click(openButton());

    await screen.findByTestId('learning-ask');
    expect(sentNamed(sent, 'LearningAiThread')[0].variables).toMatchObject({ portal: 'crm' });
  });

  it('sends the language the person reads the videos in with each question', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'hi');
    const sent: SentOperation[] = [];
    mount('/p/crm', { LearningAiThread: NO_CHAT, LearningAiAsk: { askLearningAi: { __typename: 'LearningAiAnswer', answer: 'ok', sources: [], used_watched_only: true, thread_id: 'th1', follow_ups: [] } } }, sent);
    fireEvent.click(openButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Which videos should I watch to get started?' }));

    await screen.findByText('ok');
    expect(sentNamed(sent, 'LearningAiAsk')[0].variables.input).toMatchObject({
      question: 'Which videos should I watch to get started?',
      portal: 'crm',
      language: 'hi',
    });
  });

  it('opens the video at the second an answer came from, and closes the drawer', async () => {
    mount('/p/crm', { LearningAiThread: answered });
    fireEvent.click(openButton());
    const sources = within(await screen.findByRole('group', { name: 'Where this comes from' }));
    fireEvent.click(sources.getByRole('button', { name: 'Open Making a call at 1:05. You have watched this video.' }));

    expect(screen.getByTestId('location').textContent).toBe('/watch/vid7?t=65');
    await waitFor(() => expect(screen.queryByTestId('learning-ask')).toBeNull());
  });

  it('closes the drawer from its own close button', async () => {
    mount('/');
    fireEvent.click(openButton());
    await screen.findByTestId('learning-ask');
    fireEvent.click(screen.getByRole('button', { name: 'Close Ask AI' }));

    await waitFor(() => expect(screen.queryByTestId('learning-ask')).toBeNull());
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('closes the drawer on Escape', async () => {
    mount('/');
    fireEvent.click(openButton());
    fireEvent.keyDown(await screen.findByTestId('learning-ask'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByTestId('learning-ask')).toBeNull());
  });

  it("stands clear of the Agent's tab from tablets up, and of the safe area on a phone", () => {
    mount('/');

    expect(cssFrom(openButton(), 0)).toContain('right:max(16px,env(safe-area-inset-right))');
    expect(cssFrom(openButton(), 600)).toContain('right:56px');
  });

  it('opens a drawer the width of a phone, and a side panel from tablets up', async () => {
    mount('/');
    fireEvent.click(openButton());
    await screen.findByTestId('learning-ask');
    const paper = document.querySelector('.MuiDrawer-paper') as Element;

    expect(cssFrom(paper, 0)).toContain('width:100%');
    expect(cssFrom(paper, 600)).toContain('width:480px');
  });

  it('is not shown on the watch page, which has Ask AI as a tab and a mini player in the same corner', () => {
    mount('/watch/abc');

    expect(screen.queryByRole('button', { name: 'Ask AI' })).toBeNull();
  });
});
