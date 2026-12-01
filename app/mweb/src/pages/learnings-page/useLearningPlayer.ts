import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { logs } from '@duncit/logs';

interface Args {
  /** The card on screen — the only one that plays. */
  active: boolean;
  muted: boolean;
  /** The browser refused to play with sound (no tap on the page yet). */
  onSoundBlocked: () => void;
  onProgress: (position: number, duration: number) => void;
  onEnded: () => void;
}

const isSoundRefusal = (error: unknown, video: HTMLVideoElement) =>
  error instanceof DOMException && error.name === 'NotAllowedError' && !video.muted;

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * One Learnings video's playback: it plays while its card is on screen, pauses
 * on a tap and stays paused until the next one, and reports where it is.
 * Native twin: useTutorialPlayer.
 */
export function useLearningPlayer({ active, muted, onSoundBlocked, onProgress, onEnded }: Args) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [portrait, setPortrait] = useState(true);

  // React only writes `muted` as the initial attribute, so a later toggle is set on the element.
  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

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
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      setPosition(video.currentTime);
      onProgress(video.currentTime, video.duration);
    },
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

  return { ref, handlers, playing, buffering, ended, failed, position, duration, portrait, toggle, seek };
}
