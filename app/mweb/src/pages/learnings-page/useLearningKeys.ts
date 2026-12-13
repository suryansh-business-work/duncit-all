import { useEffect, type RefObject } from 'react';
import { playerKeyAction, seekBy, stepPlaybackRate, TUTORIAL_SEEK_STEP, type PlayerKeyAction } from '@duncit/utils';

interface Args {
  /** Only the card on screen answers keys. */
  active: boolean;
  position: number;
  duration: number;
  rate: number;
  toggle: () => void;
  seek: (seconds: number) => void;
  onRate: (rate: number) => void;
  onToggleSound: () => void;
  onCycleCaptions: () => void;
  onFullscreen: () => void;
}

/** Fields that keep every key for typing, and the seek slider's own input. */
const TEXT_ENTRY = 'input, textarea, select, [contenteditable="true"]';

/** A key the focused control keeps: typing, the slider's arrows, Space on a button (which presses it). */
function ownedByControl(target: Element, key: string): boolean {
  return target.closest(TEXT_ENTRY) !== null || (key === ' ' && target.closest('button') !== null);
}

/**
 * The common player's keyboard shortcuts (playerKeyAction) on a focused
 * Learnings card: K / Space play-pause, J / L and the side arrows jump,
 * 0 / Home start over, M sound, C subtitles, F full screen, < / > speed.
 * Up / Down are left to the reel, which scrolls to the next video. Listens on
 * the card, so a key pressed on any of its controls reaches it.
 */
export function useLearningKeys(card: RefObject<HTMLElement | null>, args: Args) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (!args.active || event.altKey || event.ctrlKey || event.metaKey) return;
    const action = playerKeyAction(event.key);
    // A listener on the card only ever hears keys pressed on an element inside it.
    if (action === null || ownedByControl(event.target as Element, event.key)) return;
    const run: Partial<Record<PlayerKeyAction, () => void>> = {
      toggle: args.toggle,
      back: () => args.seek(seekBy(args.position, -TUTORIAL_SEEK_STEP, args.duration)),
      forward: () => args.seek(seekBy(args.position, TUTORIAL_SEEK_STEP, args.duration)),
      restart: () => args.seek(0),
      mute: args.onToggleSound,
      captions: args.onCycleCaptions,
      fullscreen: args.onFullscreen,
      slower: () => args.onRate(stepPlaybackRate(args.rate, -1)),
      faster: () => args.onRate(stepPlaybackRate(args.rate, 1)),
    };
    const handler = run[action];
    if (handler) {
      event.preventDefault();
      handler();
    }
  };

  // Again after every render, so the listener always reads this render's position and speed.
  useEffect(() => {
    const node = card.current;
    node?.addEventListener('keydown', onKeyDown);
    return () => node?.removeEventListener('keydown', onKeyDown);
  });
}
