import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MY_AI_SWITCHED_OFF } from '@duncit/user-context';

const m = vi.hoisted(() => ({ mutate: vi.fn(), loading: false, notifyError: vi.fn(), speaking: false, spoken: null as null | ((text: string) => void) }));
vi.mock('@duncit/shell', async (io) => {
  const actual = await io<typeof import('@duncit/shell')>();
  return {
    ...actual,
    useChatVoice: (box: Parameters<typeof actual.useChatVoice>[0]) => {
      m.spoken = box.send;
      const voice = actual.useChatVoice(box);
      return m.speaking ? { ...voice, speaking: true } : voice;
    },
  };
});
vi.mock('@apollo/client/react', async (io) => {
  const actual = await io<typeof import('@apollo/client/react')>();
  return { ...actual, useMutation: () => [m.mutate, { loading: m.loading }] };
});
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notifyError: m.notifyError,
}));

import SlackComposer from '../../src/pages/slack/SlackComposer';

const PLACEHOLDER = 'Message the channel — Enter sends, Shift+Enter for a new line';

const input = () => screen.getByTestId('slack-composer-input');
const sendButton = () => screen.getByRole('button', { name: 'Send' });
const typeMessage = (value: string) => fireEvent.change(input(), { target: { value } });

const renderComposer = (channelId = 'C1') => {
  const onSent = vi.fn();
  const switchedOn = { request: { query: MY_AI_SWITCHED_OFF }, result: { data: { myAiSwitchedOff: false } }, maxUsageCount: Number.POSITIVE_INFINITY };
  render(
    <MockedProvider mocks={[switchedOn]}>
      <SlackComposer channelId={channelId} onSent={onSent} />
    </MockedProvider>
  );
  return onSent;
};

beforeEach(() => {
  m.mutate.mockReset();
  m.notifyError.mockReset();
  m.loading = false;
  m.speaking = false;
});

describe('SlackComposer', () => {
  it('labels the message box with its placeholder for screen readers', () => {
    renderComposer();
    expect(screen.getByLabelText(PLACEHOLDER)).toBe(input());
  });

  it('disables Send until there is non-blank text', () => {
    renderComposer();
    expect(sendButton()).toBeDisabled();
    typeMessage('   ');
    expect(sendButton()).toBeDisabled();
    typeMessage('hi');
    expect(sendButton()).toBeEnabled();
  });

  it('disables Send when no channel is selected', () => {
    renderComposer('');
    typeMessage('hi');
    expect(sendButton()).toBeDisabled();
  });

  it('disables Send while a send is in flight', () => {
    m.loading = true;
    renderComposer();
    typeMessage('hi');
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
  });

  it('sends trimmed text to the channel, clears the box and reports it sent', async () => {
    m.mutate.mockResolvedValue({ data: { sendSlackMessage: { ok: true } } });
    const onSent = renderComposer();
    typeMessage('  hello  ');
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(m.mutate).toHaveBeenCalledWith({
      variables: { input: { channel: 'C1', text: 'hello', blocks_json: undefined } },
    });
    expect(input()).toHaveValue('');
  });

  it('sends on Enter but treats Shift+Enter as a newline', async () => {
    m.mutate.mockResolvedValue({});
    const onSent = renderComposer();
    typeMessage('hello');
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    expect(m.mutate).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: 'Enter' });
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(m.mutate).toHaveBeenCalledTimes(1);
  });

  it('ignores Enter when there is nothing to send', () => {
    renderComposer();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(m.mutate).not.toHaveBeenCalled();
  });

  it('reveals the Block Kit field behind the toggle and sends blocks alone', async () => {
    m.mutate.mockResolvedValue({});
    const onSent = renderComposer();
    const toggle = screen.getByRole('button', { name: 'Block Kit payload' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByLabelText(/Block Kit blocks/)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByLabelText(/Block Kit blocks/), {
      target: { value: '[{"type":"divider"}]' },
    });
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(m.mutate).toHaveBeenCalledWith({
      variables: {
        input: { channel: 'C1', text: undefined, blocks_json: '[{"type":"divider"}]' },
      },
    });
  });

  it('surfaces the server error and keeps the draft when the send throws', async () => {
    m.mutate.mockRejectedValue(new Error('missing_scope: chat:write'));
    const onSent = renderComposer();
    typeMessage('x');
    fireEvent.click(sendButton());
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('missing_scope: chat:write'));
    expect(onSent).not.toHaveBeenCalled();
    expect(input()).toHaveValue('x');
  });

  it('stringifies a non-Error rejection for the notification', async () => {
    m.mutate.mockRejectedValue('boom');
    renderComposer();
    typeMessage('x');
    fireEvent.click(sendButton());
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('boom'));
  });

  it('sends spoken words to the channel at once', async () => {
    m.mutate.mockResolvedValue({});
    const onSent = renderComposer();
    act(() => m.spoken?.('  standup in five  '));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(m.mutate).toHaveBeenCalledWith({ variables: { input: { channel: 'C1', text: 'standup in five', blocks_json: undefined } } });
  });

  it('keeps spoken words in the box while a send is in flight', () => {
    m.loading = true;
    renderComposer();
    act(() => m.spoken?.('wait for me'));
    expect(m.mutate).not.toHaveBeenCalled();
    expect(input()).toHaveValue('wait for me');
  });

  it('puts spoken words back in the box when Slack refuses them', async () => {
    m.mutate.mockRejectedValue(new Error('not_in_channel'));
    renderComposer();
    act(() => m.spoken?.('hello team'));
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('not_in_channel'));
    expect(input()).toHaveValue('hello team');
  });

  it('hides the box and holds Send while listening, keeping the draft', () => {
    m.speaking = true;
    renderComposer();
    typeMessage('half typed');
    expect(input()).not.toBeVisible();
    expect(sendButton()).toBeDisabled();
  });
});
