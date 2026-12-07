/**
 * Words spoken into the support live chat: sent at once through the page's own
 * send (once the page holds them), or kept in the box while a message is on its way.
 */
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MY_AI_SWITCHED_OFF } from '@duncit/user-context';

const m = vi.hoisted(() => ({
  speaking: false,
  box: null as null | { send: (text: string) => void; setText: (next: string | ((current: string) => string)) => void },
}));
vi.mock('@duncit/shell', async (io) => {
  const actual = await io<typeof import('@duncit/shell')>();
  return {
    ...actual,
    useChatVoice: (box: Parameters<typeof actual.useChatVoice>[0]) => {
      m.box = box as never;
      const voice = actual.useChatVoice(box);
      return m.speaking ? { ...voice, speaking: true } : voice;
    },
  };
});
vi.mock('@duncit/media-picker', async (io) => ({
  ...(await io<typeof import('@duncit/media-picker')>()),
  AttachmentUploadField: () => null,
}));

import ChatComposer from '../../src/pages/live-chat/ChatComposer';

/** The composer with its text held the way the live chat page holds it. */
function Page({ sending, onSend }: Readonly<{ sending: boolean; onSend: (text: string) => void }>) {
  const [text, setText] = useState('');
  return <ChatComposer text={text} attachments={[]} sending={sending} onText={setText} onAttachments={vi.fn()} onSend={() => onSend(text)} />;
}

const switchedOn = { request: { query: MY_AI_SWITCHED_OFF }, result: { data: { myAiSwitchedOff: false } }, maxUsageCount: Number.POSITIVE_INFINITY };
const mount = (sending = false) => {
  const onSend = vi.fn();
  render(
    <MockedProvider mocks={[switchedOn]}>
      <Page sending={sending} onSend={onSend} />
    </MockedProvider>
  );
  return onSend;
};
const box = () => {
  if (!m.box) throw new Error('the composer did not wire its voice');
  return m.box;
};

beforeEach(() => {
  m.speaking = false;
  m.box = null;
});

describe('ChatComposer — spoken words', () => {
  it('sends spoken words through the page once the page holds them', async () => {
    const onSend = mount();
    act(() => box().send('Your refund is on its way'));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('Your refund is on its way'));
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('keeps spoken words in the box while a message is on its way', () => {
    const onSend = mount(true);
    act(() => box().send('one more thing'));
    expect(screen.getByTestId('live-chat-composer-input')).toHaveValue('one more thing');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('lets the voice change the box through an updater', () => {
    mount();
    act(() => box().setText('Hello'));
    act(() => box().setText((current) => `${current} there`));
    expect(screen.getByTestId('live-chat-composer-input')).toHaveValue('Hello there');
  });

  it('hides the box and holds Send while listening', () => {
    m.speaking = true;
    mount();
    expect(screen.getByTestId('live-chat-composer-input')).not.toBeVisible();
    expect(screen.getByTestId('live-chat-send')).toBeDisabled();
  });
});
