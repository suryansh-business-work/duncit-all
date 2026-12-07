/**
 * Words spoken into the CRM chats (Ask AI on a lead, the WhatsApp composer):
 * sent at once when nothing is on its way, kept in the box otherwise.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactElement } from 'react';
import { MY_AI_SWITCHED_OFF } from '@duncit/user-context';

const m = vi.hoisted(() => ({ speaking: false, send: null as null | ((text: string) => void) }));
vi.mock('@duncit/shell', async (io) => {
  const actual = await io<typeof import('@duncit/shell')>();
  return {
    ...actual,
    useChatVoice: (box: Parameters<typeof actual.useChatVoice>[0]) => {
      m.send = box.send;
      const voice = actual.useChatVoice(box);
      return m.speaking ? { ...voice, speaking: true } : voice;
    },
  };
});

import AskAiComposer from '../../src/components/ask-ai/AskAiComposer';
import { WaMessageForm } from '../../src/forms/wa-message';

const switchedOn = { request: { query: MY_AI_SWITCHED_OFF }, result: { data: { myAiSwitchedOff: false } }, maxUsageCount: Number.POSITIVE_INFINITY };
const mount = (ui: ReactElement) => render(<MockedProvider mocks={[switchedOn]}>{ui}</MockedProvider>);
const say = (text: string) => act(() => m.send?.(text));
const box = () => screen.getByRole('textbox', { name: 'Ask about this lead…' });

beforeEach(() => {
  m.speaking = false;
  m.send = null;
});

describe('AskAiComposer — spoken words', () => {
  it('asks spoken words at once, trimmed', async () => {
    const onSend = vi.fn(async () => true);
    mount(<AskAiComposer busy={false} onSend={onSend} />);
    say('  Is this venue still open?  ');
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('Is this venue still open?'));
  });

  it('puts a spoken question back in the box when it failed', async () => {
    const onSend = vi.fn(async () => false);
    mount(<AskAiComposer busy={false} onSend={onSend} />);
    say('Who owns it?');
    await waitFor(() => expect(box()).toHaveValue('Who owns it?'));
  });

  it('keeps spoken words in the box while an answer is on its way', () => {
    const onSend = vi.fn(async () => true);
    mount(<AskAiComposer busy onSend={onSend} />);
    say('and their Instagram?');
    expect(onSend).not.toHaveBeenCalled();
    expect(box()).toHaveValue('and their Instagram?');
    expect(screen.getByTestId('crm-ask-ai-send')).toBeDisabled();
  });

  it('sends a typed question with Enter or the round send, and hides the box while listening', async () => {
    const onSend = vi.fn(async () => true);
    const { unmount } = mount(<AskAiComposer busy={false} onSend={onSend} />);
    fireEvent.change(box(), { target: { value: 'Summarise' } });
    fireEvent.click(screen.getByTestId('crm-ask-ai-send'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('Summarise'));
    // Enter with nothing typed asks nothing.
    fireEvent.keyDown(box(), { key: 'Enter' });
    fireEvent.change(box(), { target: { value: 'Next' } });
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
    expect(onSend).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(box(), { key: 'Enter' });
    await waitFor(() => expect(onSend).toHaveBeenLastCalledWith('Next'));
    unmount();
    m.speaking = true;
    mount(<AskAiComposer busy={false} onSend={onSend} />);
    expect(screen.getByRole('textbox', { name: 'Ask about this lead…', hidden: true })).not.toBeVisible();
  });
});

describe('WaMessageForm — spoken words', () => {
  it('sends spoken words at once', async () => {
    const onSubmit = vi.fn(async () => true);
    mount(<WaMessageForm onSubmit={onSubmit} />);
    say('Hi, your table is ready');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ text: 'Hi, your table is ready' })));
  });

  it('keeps spoken words in the box while a message is on its way', () => {
    const onSubmit = vi.fn(async () => true);
    mount(<WaMessageForm onSubmit={onSubmit} sending />);
    say('one more line');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('wa-message-text')).toHaveValue('one more line');
  });

  it('hides the box while listening', () => {
    m.speaking = true;
    mount(<WaMessageForm onSubmit={vi.fn(async () => true)} />);
    expect(screen.getByTestId('wa-message-text')).not.toBeVisible();
  });
});
