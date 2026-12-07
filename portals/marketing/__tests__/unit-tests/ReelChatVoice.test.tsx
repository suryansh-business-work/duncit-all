/**
 * Words spoken into the Reel chat: sent at once when the editor is free,
 * kept in the box when it is busy, too long, or the turn does not go through.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import type { SavedPrompts } from '../../src/pages/reels/studio/chat/useSavedPrompts';
import { renderWithProviders } from '../testkit';

const spoken = vi.hoisted(() => ({ speaking: false, box: null as null | { send: (text: string) => void; setText: (next: string | ((current: string) => string)) => void } }));

vi.mock('@duncit/shell', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/shell')>();
  return {
    ...actual,
    useChatVoice: (box: NonNullable<typeof spoken.box>) => {
      spoken.box = box;
      const voice = actual.useChatVoice(box as never);
      return spoken.speaking ? { ...voice, speaking: true } : voice;
    },
  };
});

import { ReelChatForm } from '../../src/forms/reel-chat';

const savedPrompts: SavedPrompts = { prompts: [], saving: false, save: vi.fn(async () => true), remove: vi.fn(async () => undefined) };
const box = () => {
  if (!spoken.box) throw new Error('the form did not wire its voice');
  return spoken.box;
};
const say = (text: string) => box().send(text);

describe('ReelChatForm — spoken words', () => {
  let onSend: ReturnType<typeof vi.fn<(text: string, imageUrls: string[]) => Promise<boolean>>>;
  beforeEach(() => {
    spoken.box = null;
    spoken.speaking = false;
    onSend = vi.fn(async () => true);
  });

  it('sends spoken words at once, trimmed, and leaves the box empty', async () => {
    renderWithProviders(<ReelChatForm busy={false} savedPrompts={savedPrompts} onSend={onSend} />);
    say('  open on the drums  ');
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('open on the drums', []));
    expect(screen.getByTestId('reel-chat-text')).toHaveValue('');
  });

  it('puts spoken words in the box instead while the editor is busy', async () => {
    renderWithProviders(<ReelChatForm busy savedPrompts={savedPrompts} onSend={onSend} />);
    say('add captions');
    await waitFor(() => expect(screen.getByTestId('reel-chat-text')).toHaveValue('add captions'));
    expect(onSend).not.toHaveBeenCalled();
  });

  it('puts words too long to send in the box, to be cut down', async () => {
    renderWithProviders(<ReelChatForm busy={false} savedPrompts={savedPrompts} onSend={onSend} />);
    const long = 'x'.repeat(2001);
    say(long);
    await waitFor(() => expect(screen.getByTestId('reel-chat-text')).toHaveValue(long));
    expect(onSend).not.toHaveBeenCalled();
  });

  it('keeps spoken words in the box when the turn did not go through, or failed', async () => {
    onSend.mockResolvedValueOnce(false);
    renderWithProviders(<ReelChatForm busy={false} savedPrompts={savedPrompts} onSend={onSend} />);
    say('make it punchy');
    await waitFor(() => expect(screen.getByTestId('reel-chat-text')).toHaveValue('make it punchy'));
    onSend.mockRejectedValueOnce(new Error('down'));
    box().setText('');
    say('slow it down');
    await waitFor(() => expect(screen.getByTestId('reel-chat-text')).toHaveValue('slow it down'));
  });

  it('lets the voice change the box through an updater, like a typed edit', async () => {
    renderWithProviders(<ReelChatForm busy={false} savedPrompts={savedPrompts} onSend={onSend} />);
    box().setText('open');
    box().setText((current) => `${current} wide`);
    await waitFor(() => expect(screen.getByTestId('reel-chat-text')).toHaveValue('open wide'));
  });

  it('hides the box, keeping what was typed, while listening', () => {
    spoken.speaking = true;
    renderWithProviders(<ReelChatForm busy={false} savedPrompts={savedPrompts} onSend={onSend} />);
    expect(screen.getByTestId('reel-chat-text')).not.toBeVisible();
  });
});
