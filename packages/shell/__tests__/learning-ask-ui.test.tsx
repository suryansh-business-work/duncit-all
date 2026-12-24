/**
 * LearningAskAi, as a person uses it: the first questions, asking by keyboard
 * or by tapping, the answer with the moments of the videos it came from, what
 * it says when the videos do not cover a question, every way a question can be
 * refused, copying, and clearing the chat. Whatever an answer contains is only
 * ever shown as text.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { Observable } from '@apollo/client/utilities';
import LearningAskAi from '../src/learning-ask/LearningAskAi';
import type { LearningAskAiProps } from '../src/learning-ask/types';
import { STAY_PENDING, type SentOperation } from './helpers/learningApollo';
import { LEARNING_LOGGER } from '../src/learning-player/learning';

const h = vi.hoisted(() => ({ confirm: vi.fn(), notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (orig) => ({
  ...(await orig<typeof import('@duncit/dialogs')>()),
  useConfirm: () => h.confirm,
  notifyError: h.notifyError,
  notifySuccess: h.notifySuccess,
}));

type Answer = Record<string, unknown> | Error;
type Script = Answer | ((variables: Record<string, unknown>) => Answer);

/** Answers each operation by name; a `{ errors }` answer is sent as the server's refusal, with its code. */
function renderAsk(answers: Record<string, Script>, props: Partial<LearningAskAiProps> = {}, sent: SentOperation[] = []) {
  const link = new ApolloLink((operation) => {
    const name = operation.operationName ?? '';
    sent.push({ name, variables: operation.variables });
    return new Observable((observer) => {
      const script = answers[name];
      const answer = typeof script === 'function' ? script(operation.variables) : script;
      if (answer === STAY_PENDING) return;
      Promise.resolve().then(() => {
        if (answer instanceof Error) observer.next({ errors: [{ message: answer.message }] });
        else if (answer && 'errors' in answer) observer.next({ errors: answer.errors as never });
        else observer.next({ data: answer as never });
        observer.complete();
      });
    });
  });
  const client = new ApolloClient({ link, cache: new InMemoryCache() });
  const onOpenSource = vi.fn();
  render(
    <ApolloProvider client={client}>
      <LearningAskAi onOpenSource={onOpenSource} {...props} />
    </ApolloProvider>,
  );
  return { onOpenSource, user: userEvent.setup() };
}

const source = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningAiSource',
  tutorial_id: id,
  title: `Video ${id}`,
  portal: 'crm',
  start_sec: 65,
  snippet: `Words said in ${id}`,
  watched: true,
  ...over,
});
const line = (id: string, role: string, content: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningAiMessage',
  id,
  role,
  content,
  sources: [],
  follow_ups: [],
  used_watched_only: true,
  created_at: '2026-12-24T10:00:00.000Z',
  ...over,
});
const chatOf = (messages: unknown[]) => ({ learningAiThread: { __typename: 'LearningAiThread', thread_id: 'th1', portal: null, tutorial_id: null, messages } });
const NO_CHAT = { learningAiThread: null };
const replyOf = (over: Record<string, unknown> = {}) => ({
  askLearningAi: { __typename: 'LearningAiAnswer', answer: 'Press Call to dial the lead.', sources: [], used_watched_only: true, thread_id: 'th1', follow_ups: [], ...over },
});
const refused = (code: string, message = 'Server words', extensions: Record<string, unknown> = {}) => ({ errors: [{ message, extensions: { code, ...extensions } }] });

const asked = (sent: SentOperation[]) => sent.filter((operation) => operation.name === 'LearningAiAsk').map((operation) => (operation.variables.input as { question: string }).question);
const box = () => screen.getByRole('textbox', { name: 'Ask a question' });

const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

describe('the first look', () => {
  it('says the chat is loading while it is read', () => {
    renderAsk({ LearningAiThread: STAY_PENDING });
    expect(screen.getByLabelText('Loading your chat')).toBeInTheDocument();
    expect(screen.queryByTestId('learning-ask-empty')).not.toBeInTheDocument();
  });

  it('offers three questions to start with, and nothing to clear, before anything has been asked', async () => {
    renderAsk({ LearningAiThread: NO_CHAT });
    const starters = within(await screen.findByRole('group', { name: 'Questions to start with' }));
    expect(starters.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'What should I do first when I get a new lead?',
      'Which videos should I watch to get started?',
      'Give me a short summary of what I have watched.',
    ]);
    expect(screen.getByRole('heading', { name: 'Ask AI' })).toBeInTheDocument();
    expect(screen.getByText('Ask about what you have learned')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear chat' })).not.toBeInTheDocument();
  });

  it('shows the chat the person already has, question and answer', async () => {
    renderAsk({ LearningAiThread: chatOf([line('m1', 'user', 'Earlier question'), line('m2', 'assistant', 'Earlier answer')]) });
    expect(await screen.findByText('Earlier question')).toBeInTheDocument();
    expect(screen.getByText('Earlier answer')).toBeInTheDocument();
    expect(screen.getByText('You asked:')).toBeInTheDocument();
    expect(screen.getByText('Answer:')).toBeInTheDocument();
    expect(screen.queryByTestId('learning-ask-empty')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear chat' })).toBeInTheDocument();
  });

  it('says the chat could not be read and reads it again on request', async () => {
    let calls = 0;
    renderAsk({ LearningAiThread: () => (++calls === 1 ? new Error('offline') : chatOf([line('m1', 'user', 'Back again')])) });
    expect(await screen.findByText("We couldn't load your chat.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back again')).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load your chat.")).not.toBeInTheDocument();
  });

  it('puts the cursor in the box in a drawer, and leaves it alone in a page', async () => {
    renderAsk({ LearningAiThread: NO_CHAT }, { variant: 'drawer' });
    await screen.findByTestId('learning-ask-empty');
    expect(box()).toHaveFocus();
  });

  it('keeps the focus where it was in a page', async () => {
    renderAsk({ LearningAiThread: NO_CHAT });
    await screen.findByTestId('learning-ask-empty');
    expect(box()).not.toHaveFocus();
  });
});

describe('asking', () => {
  it('sends a typed question on Enter with its context, shows it at once, and says the videos are being searched', async () => {
    const sent: SentOperation[] = [];
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: STAY_PENDING }, { portal: 'crm', tutorialId: 'v1', language: 'hi' }, sent);
    await screen.findByTestId('learning-ask-empty');
    await user.type(box(), 'How do I call a lead?{Enter}');

    expect(await screen.findByText('How do I call a lead?')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Looking through the videos');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(sent.find((operation) => operation.name === 'LearningAiAsk')?.variables.input).toMatchObject({
      question: 'How do I call a lead?',
      portal: 'crm',
      tutorial_id: 'v1',
      language: 'hi',
    });
    expect(sent.find((operation) => operation.name === 'LearningAiThread')?.variables).toMatchObject({ portal: 'crm', tutorial_id: 'v1' });
  });

  it('answers a tapped starter question', async () => {
    const sent: SentOperation[] = [];
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf() }, {}, sent);
    await user.click(await screen.findByRole('button', { name: 'Which videos should I watch to get started?' }));
    expect(await screen.findByText('Press Call to dial the lead.')).toBeInTheDocument();
    expect(asked(sent)).toEqual(['Which videos should I watch to get started?']);
    expect(screen.queryByTestId('learning-ask-empty')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear chat' })).toBeInTheDocument();
  });

  it('cites the moments the answer came from, counts the videos watched once each, and says when one was not watched', async () => {
    const sources = [source('a'), source('a', { start_sec: 130 }), source('b', { watched: false, start_sec: 5 })];
    const { user, onOpenSource } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf({ sources, used_watched_only: false }) });
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'Where is it?{Enter}');

    const cited = within(await screen.findByRole('group', { name: 'Where this comes from' }));
    expect(cited.getAllByRole('button').map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Open Video a at 1:05. You have watched this video.',
      'Open Video a at 2:10. You have watched this video.',
      'Open Video b at 0:05',
    ]);
    expect(screen.getByText('Based on 1 video you watched')).toBeInTheDocument();
    expect(screen.getByText('Also uses a video you have not watched yet.')).toBeInTheDocument();

    await user.click(cited.getByRole('button', { name: 'Open Video b at 0:05' }));
    expect(onOpenSource).toHaveBeenCalledWith({ tutorial_id: 'b', start_sec: 5 });
  });

  it('says how many videos watched an answer rests on, and nothing about unwatched ones when there are none', async () => {
    const sources = [source('a'), source('c', { start_sec: 30 })];
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf({ sources }) });
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'What next?{Enter}');
    expect(await screen.findByText('Based on 2 videos you watched')).toBeInTheDocument();
    expect(screen.queryByText('Also uses a video you have not watched yet.')).not.toBeInTheDocument();
  });

  it('shows no sources and no "based on" line when the videos do not cover the question', async () => {
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf({ answer: 'The videos do not cover that.' }) });
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'What is the weather?{Enter}');
    expect(await screen.findByText('The videos do not cover that.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Where this comes from' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Based on/)).not.toBeInTheDocument();
  });

  it('offers the follow-up questions of the last answer as taps, and asks the one tapped', async () => {
    const sent: SentOperation[] = [];
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf({ follow_ups: ['And then?', 'Why?'] }) }, {}, sent);
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'First{Enter}');
    const followUps = within(await screen.findByRole('group', { name: 'Follow-up questions' }));
    expect(followUps.getAllByRole('button').map((chip) => chip.textContent)).toEqual(['And then?', 'Why?']);
    await user.click(followUps.getByRole('button', { name: 'Why?' }));
    await waitFor(() => expect(asked(sent)).toEqual(['First', 'Why?']));
  });

  it('shows what an answer contains as text, never as markup or links', async () => {
    const hostile = [
      'Steps:',
      '1. **Open** the lead',
      '2. Press `Call`',
      '',
      '- <img src=x onerror=alert(1)>',
      '- <script>alert(1)</script> [open](javascript:alert(1))',
    ].join('\n');
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: replyOf({ answer: hostile }) });
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'Steps?{Enter}');

    const answer = await screen.findByTestId('learning-ask-answer');
    expect(answer.querySelector('img, script, a, iframe')).toBeNull();
    expect(answer.querySelector('strong')?.textContent).toBe('Open');
    expect(answer.querySelector('code')?.textContent).toBe('Call');
    expect(answer.querySelector('ol')?.querySelectorAll('li')).toHaveLength(2);
    const bullets = answer.querySelector('ul')?.querySelectorAll('li');
    expect(bullets?.[0].textContent).toBe('<img src=x onerror=alert(1)>');
    expect(bullets?.[1].textContent).toBe('<script>alert(1)</script> [open](javascript:alert(1))');
  });
});

describe('when a question is not answered', () => {
  const cases: [string, Answer, string, boolean][] = [
    ['it fails for no clear reason', new Error('boom'), "We couldn't answer that. Try again.", true],
    ['the person has asked too many', refused('RATE_LIMITED', 'Wait', { retry_after_s: 130 }), 'You have asked many questions. Try again in 3 min.', false],
    ['an AI usage limit is reached', refused('AI_LIMIT_REACHED', 'Your monthly AI limit is used up.'), 'Your monthly AI limit is used up.', false],
    ['an AI usage limit is reached without words of its own', refused('AI_LIMIT_REACHED', ''), 'The AI usage limit has been reached.', false],
    ['Ask AI is switched off', refused('AI_FEATURE_DISABLED'), 'Ask AI is switched off right now.', false],
    ['the person may not ask about these videos', refused('FORBIDDEN'), 'You cannot ask about these videos.', false],
    ['the question is not valid', refused('BAD_USER_INPUT'), 'That question cannot be asked. Check it and try again.', false],
  ];

  it.each(cases)('says so plainly when %s', async (_name, failure, text, canRetry) => {
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: failure });
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'A private question{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByText('A private question')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' }) !== null).toBe(canRetry);
    expect(screen.queryByText('Press Call to dial the lead.')).not.toBeInTheDocument();
  });

  it('asks the same question again on "Try again" and shows the answer', async () => {
    const sent: SentOperation[] = [];
    let calls = 0;
    const { user } = renderAsk({ LearningAiThread: NO_CHAT, LearningAiAsk: () => (++calls === 1 ? new Error('boom') : replyOf()) }, {}, sent);
    await user.type(await screen.findByRole('textbox', { name: 'Ask a question' }), 'Call a lead{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Press Call to dial the lead.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(asked(sent)).toEqual(['Call a lead', 'Call a lead']);
  });
});

describe('copying an answer', () => {
  it('copies the answer and says so', async () => {
    const { user } = renderAsk({ LearningAiThread: chatOf([line('m1', 'assistant', 'Press Call.')]) });
    await user.click(await screen.findByRole('button', { name: 'Copy the answer' }));
    await waitFor(() => expect(h.notifySuccess).toHaveBeenCalledWith('Answer copied'));
    expect(writeText).toHaveBeenCalledWith('Press Call.');
  });

  it('says so when the answer cannot be copied', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { user } = renderAsk({ LearningAiThread: chatOf([line('m1', 'assistant', 'Press Call.')]) });
    await user.click(await screen.findByRole('button', { name: 'Copy the answer' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't copy the answer."));
  });
});

describe('clearing the chat', () => {
  const existing = chatOf([line('m1', 'user', 'Earlier question'), line('m2', 'assistant', 'Earlier answer')]);

  it('deletes the chat after the person agrees and starts over with the first questions', async () => {
    h.confirm.mockResolvedValue(true);
    const sent: SentOperation[] = [];
    const { user } = renderAsk({ LearningAiThread: existing, LearningAiClear: { clearLearningAiThread: true } }, {}, sent);
    await user.click(await screen.findByRole('button', { name: 'Clear chat' }));

    expect(await screen.findByTestId('learning-ask-empty')).toBeInTheDocument();
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Clear this chat?', confirmLabel: 'Clear chat', destructive: true }));
    expect(sent.find((operation) => operation.name === 'LearningAiClear')?.variables).toEqual({ thread_id: 'th1' });
    expect(screen.queryByText('Earlier answer')).not.toBeInTheDocument();
    expect(h.notifySuccess).toHaveBeenCalledWith('Chat cleared');
  });

  it('keeps the chat and sends nothing when the person says no', async () => {
    h.confirm.mockResolvedValue(false);
    const sent: SentOperation[] = [];
    const { user } = renderAsk({ LearningAiThread: existing }, {}, sent);
    await user.click(await screen.findByRole('button', { name: 'Clear chat' }));
    await waitFor(() => expect(h.confirm).toHaveBeenCalled());
    expect(screen.getByText('Earlier answer')).toBeInTheDocument();
    expect(sent.some((operation) => operation.name === 'LearningAiClear')).toBe(false);
  });
});
