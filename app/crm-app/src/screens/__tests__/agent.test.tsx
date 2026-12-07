import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { CrmAppAgentAvailabilityDocument, CrmAppAgentChatDocument } from '@/graphql/agent';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { AgentScreen } from '../agent/AgentScreen';

/** More › Agent: the Agent every console offers, as a phone chat. */
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };
const reply = (over: Record<string, unknown> = {}) => ({
  answer: 'Created 1 of 2 pods. 1 could not be created.',
  items: [
    {
      kind: 'POD',
      ok: true,
      ref: 'badminton-1',
      title: 'Badminton night',
      detail: 'Smash Arena, approved',
      when: '2026-12-05T12:30:00.000Z',
    },
    {
      kind: 'POD',
      ok: false,
      ref: null,
      title: 'Badminton two',
      detail: 'No free slot',
      when: null,
    },
  ],
  ...over,
});

let availability: () => unknown;
let chat: jest.Mock;
const chatCalls = () => request.mock.calls.filter(([doc]) => doc === CrmAppAgentChatDocument);

beforeEach(() => {
  jest.clearAllMocks();
  availability = () => ({ is_available: true, can_act: true, max_batch: 10 });
  chat = jest.fn(async () => reply());
  request.mockImplementation(async (doc: unknown, vars: unknown) => {
    if (doc === CrmAppAgentAvailabilityDocument) return { agentAvailability: availability() };
    if (doc === CrmAppAgentChatDocument) return { agentChat: await chat(vars) };
    throw new Error('unexpected request');
  });
});

const open = async () => {
  renderWithTheme(<AgentScreen />);
  await act(async () => undefined);
};
const say = (text: string) => {
  fireEvent.changeText(screen.getByTestId('agent-composer'), text);
  fireEvent.press(screen.getByTestId('agent-composer-send'));
};

it('carries out a request and lists everything, created or not', async () => {
  await open();
  say(' create 2 badminton pods ');
  expect(await screen.findByTestId('agent-results', {}, WAIT)).toBeOnTheScreen();
  expect(screen.getByText('create 2 badminton pods')).toBeOnTheScreen();
  expect(screen.getByText('Created 1 of 2 pods. 1 could not be created.')).toBeOnTheScreen();
  const made = screen.getByTestId('agent-result-badminton-1');
  expect(within(made).getByText('badminton-1')).toBeOnTheScreen();
  expect(within(made).getByText(/Dec.* · Smash Arena, approved/)).toBeOnTheScreen();
  const failed = screen.getByTestId('agent-result-Badminton two');
  expect(within(failed).getByText('Not created')).toBeOnTheScreen();
  expect(within(failed).getByText('No free slot')).toBeOnTheScreen();
  // The box is empty again, and the suggestions have gone.
  expect(screen.getByTestId('agent-composer').props.value).toBe('');
  expect(screen.queryByTestId('agent-suggestion')).toBeNull();
});

it('gives a run time to finish, so a slow one is never repeated by mistake', async () => {
  await open();
  say('create 10 pods');
  await screen.findByTestId('agent-results', {}, WAIT);
  const [, variables, options] = chatCalls()[0];
  expect(variables).toEqual({ input: { message: 'create 10 pods', history: [] } });
  expect(options.timeoutMs).toBeGreaterThanOrEqual(120_000);
});

it('sends back only the text of each turn, never what was made', async () => {
  await open();
  say('create 2 pods');
  await screen.findByTestId('agent-results', {}, WAIT);
  chat.mockResolvedValueOnce(reply({ answer: 'Done.', items: [] }));
  say('the same again');
  expect(await screen.findByText('Done.', {}, WAIT)).toBeOnTheScreen();
  expect(chat.mock.calls[1][0]).toEqual({
    input: {
      message: 'the same again',
      history: [
        { role: 'USER', content: 'create 2 pods' },
        { role: 'AGENT', content: 'Created 1 of 2 pods. 1 could not be created.' },
      ],
    },
  });
});

it('starts from a suggestion', async () => {
  await open();
  expect(screen.getByText(/creates up to 10 at a time/)).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('agent-suggestion-1'));
  await screen.findByTestId('agent-results', {}, WAIT);
  expect(chat.mock.calls[0][0].input.message).toBe('Create 10 book club pods');
});

it('waits for an answer before it takes the next message, and sends nothing blank', async () => {
  let answer: (value: unknown) => void = () => undefined;
  chat.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await open();
  say('   ');
  expect(chat).not.toHaveBeenCalled();
  say('create a pod');
  expect(screen.getByTestId('chat-thinking')).toBeOnTheScreen();
  // A spinner stands in for Send until the answer is in, so a second message cannot go.
  fireEvent.changeText(screen.getByTestId('agent-composer'), 'and another');
  expect(screen.queryByTestId('agent-composer-send')).toBeNull();
  expect(screen.getByTestId('agent-composer-send-busy')).toBeOnTheScreen();
  expect(chat).toHaveBeenCalledTimes(1);
  await act(async () => answer(reply()));
  expect(screen.queryByTestId('chat-thinking')).toBeNull();
  expect(screen.getByTestId('agent-composer-send')).toBeOnTheScreen();
});

it('keeps the request in the thread and says when the Agent could not be reached', async () => {
  chat.mockRejectedValueOnce(new Error('offline'));
  await open();
  say('create a pod');
  expect(await screen.findByTestId('agent-error', {}, WAIT)).toHaveTextContent(
    /Could not reach the agent/,
  );
  expect(screen.getByText('create a pod')).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('agent-error-close'));
  expect(screen.queryByTestId('agent-error')).toBeNull();
});

it('starts over, and drops an answer that belongs to the old thread', async () => {
  let answer: (value: unknown) => void = () => undefined;
  chat.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await open();
  expect(screen.queryByTestId('chat-restart')).toBeNull();
  say('create a pod');
  fireEvent.press(screen.getByTestId('chat-restart'));
  expect(screen.queryByText('create a pod')).toBeNull();
  await act(async () => answer(reply()));
  expect(screen.queryByTestId('agent-results')).toBeNull();
  expect(screen.getByTestId('agent-suggestion')).toBeOnTheScreen();
});

it('drops a late failure of the old thread too', async () => {
  let refuse: (error: Error) => void = () => undefined;
  chat.mockImplementationOnce(() => new Promise((_resolve, reject) => (refuse = reject)));
  await open();
  say('create a pod');
  fireEvent.press(screen.getByTestId('chat-restart'));
  await act(async () => refuse(new Error('late')));
  expect(screen.queryByTestId('agent-error')).toBeNull();
});

it('says when there is no AI key and takes no message', async () => {
  availability = () => ({ is_available: false, can_act: true, max_batch: 10 });
  await open();
  expect(await screen.findByTestId('agent-not-configured', {}, WAIT)).toBeOnTheScreen();
  expect(screen.getByTestId('agent-composer').props.editable).toBe(false);
  expect(screen.getByTestId('agent-composer-send')).toBeDisabled();
  expect(screen.queryByTestId('agent-suggestion')).toBeNull();
  say('create a pod');
  expect(chat).not.toHaveBeenCalled();
});

it('says when this person may ask but not create', async () => {
  availability = () => ({ is_available: true, can_act: false, max_batch: 10 });
  await open();
  expect(await screen.findByTestId('agent-read-only', {}, WAIT)).toBeOnTheScreen();
  say('what can you do?');
  await waitFor(() => expect(chat).toHaveBeenCalledTimes(1));
  await screen.findByTestId('agent-results', {}, WAIT);
});

it('still works when availability could not be read', async () => {
  availability = () => {
    throw new Error('offline');
  };
  await open();
  say('create a pod');
  expect(await screen.findByTestId('agent-results', {}, WAIT)).toBeOnTheScreen();
});
