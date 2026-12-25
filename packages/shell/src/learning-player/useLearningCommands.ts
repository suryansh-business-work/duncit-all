import type { KeyboardEvent } from 'react';
import { nextCaptionChoice, seekBy, type CaptionChoice, type CaptionState } from '@duncit/utils';
import { runKey, type PlayerCommands } from './learningCommands';
import { keyBelongsToPlayer, learningKeyFor } from './learningKeys';
import { stepSpeed } from './learningSpeed';
import { FRAME_STEP_SEC } from './learningTime';
import type { LearningPrefs } from './learningPrefs';

interface Args {
  prefs: LearningPrefs;
  update: (patch: Partial<LearningPrefs>) => void;
  video: { toggle: () => void; seek: (seconds: number) => void; position: number; duration: number; playing: boolean };
  captions: Pick<CaptionState, 'available' | 'choice'>;
  chooseCaptions: (choice: CaptionChoice) => void;
  toggleLanguage: () => void;
  toggleFullscreen: () => void;
  togglePip: () => void;
  toggleTheater: () => void;
  setLoopPoint: (point: 'a' | 'b') => void;
  clearLoop: () => void;
  snapshot: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  toggleStats: () => void;
  toggleHelp: () => void;
  /** Told after the speed changes, so it can be said aloud. */
  sayRate: (rate: number) => void;
  /** Called by every key press: the controls wake up. */
  wake: () => void;
}

const roundVolume = (value: number) => Math.round(value * 100) / 100;

/** What each button and key does, in one place, and the keyboard handler that reads the key map. */
export function useLearningCommands(args: Args) {
  const { prefs, update, video, captions } = args;
  const commands: PlayerCommands = {
    toggle: video.toggle,
    seekBy: (seconds) => video.seek(seekBy(video.position, seconds, video.duration)),
    seekToPercent: (percent) => {
      if (video.duration > 0) video.seek((video.duration * percent) / 100);
    },
    seekToStart: () => video.seek(0),
    seekToEnd: () => {
      if (video.duration > 0) video.seek(video.duration);
    },
    changeVolume: (delta, max) => {
      const volume = roundVolume(Math.min(max, Math.max(0, prefs.volume + delta)));
      update({ volume, muted: volume === 0 });
    },
    toggleMute: () => update({ muted: !prefs.muted }),
    changeSpeed: (step) => {
      const rate = stepSpeed(prefs.rate, step);
      update({ rate });
      args.sayRate(rate);
    },
    toggleFullscreen: args.toggleFullscreen,
    toggleTheater: args.toggleTheater,
    togglePip: args.togglePip,
    cycleCaptions: () => args.chooseCaptions(nextCaptionChoice(captions.available, captions.choice)),
    toggleLanguage: args.toggleLanguage,
    stepFrame: (direction) => {
      if (!video.playing) video.seek(video.position + direction * FRAME_STEP_SEC);
    },
    setLoopPoint: args.setLoopPoint,
    clearLoop: args.clearLoop,
    snapshot: args.snapshot,
    next: () => args.onNext?.(),
    previous: () => args.onPrevious?.(),
    toggleStats: args.toggleStats,
    toggleHelp: args.toggleHelp,
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement> | globalThis.KeyboardEvent) => {
    args.wake();
    if (!keyBelongsToPlayer(event.target, event.key)) return;
    const key = learningKeyFor(event);
    if (!key) return;
    event.preventDefault();
    runKey(key, commands);
  };

  return { commands, onKeyDown };
}
