/**
 * The Ask Bot composer: typed questions go on submit; spoken ones are asked at
 * once, or wait in the box while the bot is still answering.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const spoken = vi.hoisted(() => ({ speaking: false, send: null as null | ((text: string) => void) }));

vi.mock('../src/chat-voice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/chat-voice')>();
  return {
    ...actual,
    useChatVoice: (box: Parameters<typeof actual.useChatVoice>[0]) => {
      spoken.send = box.send;
      const voice = actual.useChatVoice(box);
      return spoken.speaking ? { ...voice, speaking: true } : voice;
    },
  };
});

import { BotComposer } from '../src/chrome/ask-bot/BotComposer';

const mount = (loading: boolean, onAsk = vi.fn()) => {
  const view = render(
    <MockedProvider mocks={[]}>
      <BotComposer placeholder="Ask anything" loading={loading} onAsk={onAsk} focusOnOpen={false} />
    </MockedProvider>,
  );
  return { onAsk, view };
};

beforeEach(() => {
  spoken.send = null;
  spoken.speaking = false;
});

describe('BotComposer', () => {
  it('asks a typed question on submit and clears the box', () => {
    const { onAsk } = mount(false);
    fireEvent.change(screen.getByTestId('ask-bot-composer'), { target: { value: 'How many pods today?' } });
    fireEvent.click(screen.getByTestId('ask-bot-send'));
    expect(onAsk).toHaveBeenCalledWith('How many pods today?');
    expect(screen.getByTestId('ask-bot-composer')).toHaveValue('');
  });

  it('asks spoken words at once while the bot is free', () => {
    const { onAsk } = mount(false);
    act(() => spoken.send?.('Who joined this week?'));
    expect(onAsk).toHaveBeenCalledWith('Who joined this week?');
  });

  it('keeps spoken words in the box while the bot is still answering, and sends nothing', () => {
    const { onAsk } = mount(true);
    act(() => spoken.send?.('And yesterday?'));
    expect(onAsk).not.toHaveBeenCalled();
    expect(screen.getByTestId('ask-bot-composer')).toHaveValue('And yesterday?');
    fireEvent.submit(screen.getByTestId('ask-bot-composer').closest('form') as HTMLFormElement);
    expect(onAsk).not.toHaveBeenCalled();
  });

  it('hides the box and holds Send while listening, keeping what was typed', () => {
    spoken.speaking = true;
    mount(false);
    fireEvent.change(screen.getByTestId('ask-bot-composer'), { target: { value: 'half a question' } });
    expect(screen.getByTestId('ask-bot-composer')).not.toBeVisible();
    expect(screen.getByTestId('ask-bot-composer')).toHaveValue('half a question');
    expect(screen.getByTestId('ask-bot-send')).toBeDisabled();
  });
});
