import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { logs } from '@duncit/logs';
import { bufferedFraction } from '@duncit/utils';

interface Args {
  /** The file on the element; undefined while the card is too far away to load. */
  src: string | undefined;
  /** The card on screen — the only one that plays. */
  active: boolean;
  muted: boolean;
  /** Playback speed (PLAYBACK_RATES). */
  rate: number;
  /** The browser refused to play with sound (no tap on the page yet). */
  onSoundBlocked: () => void;
  onProgress: (position: number, duration: number) => void;
  onEnded: () => void;
}

const isSoundRefusal = (error: unknown, video: HTMLVideoElement) =>
  error instanceof DOMException && error.name === 'NotAllowedError' && !video.muted;

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** How much of the bar is loaded around the playhead (0..1), from the element's buffered ranges. */
const loadedShare = (video: HTMLVideoElement) => {
  const { buffered } = video;
  const ranges = Array.from({ length: buffered.length }, (_, index) => ({ start: buffered.start(index), end: buffered.end(index) }));
  return bufferedFraction(ranges, video.duration, video.currentTime);
};

/**
 * One Learnings video's playback: it plays while its card is on screen, pauses
 * on a tap and stays paused until the next one, and reports where it is.
 * A new `src` is the same video in another language: it carries on from the same second.
 * Native twin: useTutorialPlayer.
 */
export function useLearningPlayer({ src, active, muted, rate, onSoundBlocked, onProgress, onEnded }: Args) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [portrait, setPortrait] = useState(true);
  const [buffered, setBuffered] = useState(0);
  const lastSrc = useRef(src);
  // Set while the new language loads: where to carry on, and whether it was playing.
  const resume = useRef<{ at: number; play: boolean } | null>(null);

  // Before the old position is lost: the browser rewinds a video whose src changed.
  useLayoutEffect(() => {
    const previous = lastSrc.current;
    lastSrc.current = src;
    if (!previous || !src || previous === src) return;
    // A second change before the first has loaded keeps the first one's place.
    resume.current ??= { at: ended ? 0 : position, play: playing || ended };
    setEnded(false);
  }, [src, ended, playing, position]);

  // React only writes `muted` as the initial attribute, so a later toggle is set on the element.
  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  // The default rate too: a reload (a retry, a new src) resets playbackRate to it.
  useEffect(() => {
    const video = ref.current;
    if (video) {
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
    }
  }, [rate]);

  const play = useCallback(async () => {
    const video = ref.current;
    if (!video) return;
    try {
      await video.play();
    } catch (error) {
      if (!isSoundRefusal(error, video)) {
        // A refused play() is routine — a swipe that pauses the video before it starts aborts it.
        logs.mWeb.debug('LearningsPage', 'play', { error });
        return;
      }
      // Safari only plays with sound after a tap on that video: carry on muted.
      video.muted = true;
      onSoundBlocked();
      await video.play().catch((retryError: unknown) => logs.mWeb.debug('LearningsPage', 'play', { error: retryError }));
    }
  }, [onSoundBlocked]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (active) {
      play().catch(() => undefined);
      return;
    }
    video.pause();
  }, [active, play]);

  const toggle = useCallback(() => {
    const video = ref.current;
    if (!video) return;
    if (!failed && !video.paused) {
      video.pause();
      return;
    }
    // A failed source stays failed until it is loaded again.
    if (failed) {
      setFailed(false);
      video.load();
    }
    play().catch(() => undefined);
  }, [failed, play]);

  const seek = useCallback((seconds: number) => {
    const video = ref.current;
    if (!video) return;
    video.currentTime = seconds;
    setPosition(seconds);
    setEnded(false);
  }, []);

  const handlers = {
    onLoadedMetadata: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      setDuration(finite(video.duration));
      setPortrait(video.videoHeight >= video.videoWidth);
      setFailed(false);
      const from = resume.current;
      resume.current = null;
      if (!from) return;
      video.currentTime = from.at;
      if (from.play) play().catch(() => undefined);
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      if (resume.current) return;
      setPosition(video.currentTime);
      setBuffered(loadedShare(video));
      onProgress(video.currentTime, video.duration);
    },
    onProgress: (event: SyntheticEvent<HTMLVideoElement>) => setBuffered(loadedShare(event.currentTarget)),
    onPlay: () => {
      setPlaying(true);
      setEnded(false);
    },
    onPlaying: () => setBuffering(false),
    onWaiting: () => setBuffering(true),
    onPause: () => setPlaying(false),
    onEnded: () => {
      setPlaying(false);
      setEnded(true);
      onEnded();
    },
    onError: () => {
      setPlaying(false);
      setBuffering(false);
      setFailed(true);
    },
  };

  return { ref, handlers, playing, buffering, ended, failed, position, duration, buffered, portrait, toggle, seek };
}
