import type { LearningKey } from './learningKeys';

/** What the player can be told to do: the buttons, the keys and the menus all go through these. */
export interface PlayerCommands {
  toggle: () => void;
  /** A jump of this many seconds (negative goes back). */
  seekBy: (seconds: number) => void;
  /** A jump to this share of the video, 0..100. */
  seekToPercent: (percent: number) => void;
  seekToStart: () => void;
  seekToEnd: () => void;
  /** Moves the volume by `delta` (1 = 100 %) up to `max`. */
  changeVolume: (delta: number, max: number) => void;
  toggleMute: () => void;
  changeSpeed: (step: 1 | -1) => void;
  toggleFullscreen: () => void;
  toggleTheater: () => void;
  togglePip: () => void;
  cycleCaptions: () => void;
  toggleLanguage: () => void;
  /** One frame forward or back; only while paused. */
  stepFrame: (direction: 1 | -1) => void;
  setLoopPoint: (point: 'a' | 'b') => void;
  clearLoop: () => void;
  snapshot: () => void;
  next: () => void;
  previous: () => void;
  toggleStats: () => void;
  toggleHelp: () => void;
}

/** Up / down moves the volume by 5 % within 100 %; with Shift by 10 % within 300 %. */
export const VOLUME_STEP = 0.05;
export const BOOST_STEP = 0.1;
/** The ordinary seek and the long seek, in seconds. */
export const SEEK_SHORT_SEC = 5;
export const SEEK_LONG_SEC = 10;

/** Runs the command a key stands for. */
export function runKey({ action, percent }: LearningKey, c: PlayerCommands): void {
  const table: Record<Exclude<LearningKey['action'], 'seekPercent'>, () => void> = {
    toggle: c.toggle,
    back5: () => c.seekBy(-SEEK_SHORT_SEC),
    forward5: () => c.seekBy(SEEK_SHORT_SEC),
    back10: () => c.seekBy(-SEEK_LONG_SEC),
    forward10: () => c.seekBy(SEEK_LONG_SEC),
    volumeUp: () => c.changeVolume(VOLUME_STEP, 1),
    volumeDown: () => c.changeVolume(-VOLUME_STEP, 1),
    boostUp: () => c.changeVolume(BOOST_STEP, 3),
    boostDown: () => c.changeVolume(-BOOST_STEP, 3),
    mute: c.toggleMute,
    fullscreen: c.toggleFullscreen,
    theater: c.toggleTheater,
    pip: c.togglePip,
    captions: c.cycleCaptions,
    language: c.toggleLanguage,
    slower: () => c.changeSpeed(-1),
    faster: () => c.changeSpeed(1),
    start: c.seekToStart,
    end: c.seekToEnd,
    frameBack: () => c.stepFrame(-1),
    frameForward: () => c.stepFrame(1),
    loopA: () => c.setLoopPoint('a'),
    loopB: () => c.setLoopPoint('b'),
    loopClear: c.clearLoop,
    snapshot: c.snapshot,
    next: c.next,
    previous: c.previous,
    stats: c.toggleStats,
    help: c.toggleHelp,
  };
  if (action === 'seekPercent') c.seekToPercent(percent ?? 0);
  else table[action]();
}
