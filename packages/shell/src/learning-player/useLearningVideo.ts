import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { clampTime } from '@duncit/utils';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { elementVolume } from './learningAudio';

interface Args {
  /** Playback speed, 0.25..4. */
  rate: number;
  /** Keep the voice's pitch at any speed (the browser's own setting). */
  preservePitch: boolean;
  /** 0..3: the element carries up to 100 %, the audio graph the rest. */
  volume: number;
  muted: boolean;
  /** Where the video opens, in seconds; 0 or absent from the start. */
  startAt?: number;
  onPlay: () => void;
  /** Where the video is and how long it is, in seconds, as it plays. */
  onTime: (position: number, duration: number) => void;
  onEnded: () => void;
}

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** A refused play() (autoplay rules, a pause before it started) is routine: the button still works. */
const play = (video: HTMLVideoElement) => {
  Promise.resolve(video.play()).catch((error: unknown) =>
    LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'play', { message: messageOf(error) }),
  );
};

/** The end of the loaded stretch the playhead is in, in seconds (0 when it is in none). */
export function bufferedEnd(video: Pick<HTMLVideoElement, 'buffered' | 'currentTime'>): number {
  const { buffered, currentTime } = video;
  for (let index = 0; index < buffered.length; index += 1) {
    if (buffered.start(index) <= currentTime + 0.1 && currentTime <= buffered.end(index)) return buffered.end(index);
  }
  return 0;
}

/**
 * One Learning's `<video>`: play / pause, the playhead, seeking, the buffer, the
 * speed, the volume. The `<video>` is never remounted: a new source (another
 * language or quality) keeps the place through `keepPlace`, and the speed, pitch
 * and volume are put back each time a source loads.
 */
export function useLearningVideo({ rate, preservePitch, volume, muted, startAt = 0, onPlay, onTime, onEnded }: Args) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [ended, setEnded] = useState(false);
  const [position, setPosition] = useState(startAt > 0 ? startAt : 0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const frame = useRef<number | null>(null);
  const lastTime = useRef(startAt > 0 ? startAt : 0);
  const resume = useRef<{ at: number; play: boolean } | null>(startAt > 0 ? { at: startAt, play: false } : null);
  const settings = useRef({ rate, preservePitch });
  settings.current = { rate, preservePitch };

  const applySpeed = useCallback((video: HTMLVideoElement) => {
    // A new source resets playbackRate to the default rate, so both are set.
    video.defaultPlaybackRate = settings.current.rate;
    video.playbackRate = settings.current.rate;
    video.preservesPitch = settings.current.preservePitch;
  }, []);

  useEffect(() => {
    if (ref.current) applySpeed(ref.current);
  }, [rate, preservePitch, applySpeed]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.volume = elementVolume(volume);
    video.muted = muted;
  }, [volume, muted]);

  const toggle = useCallback(() => {
    const video = ref.current;
    if (!video) return;
    if (failed) {
      // A failed source stays failed until it is loaded again.
      setFailed(false);
      video.load();
    } else if (!video.paused) {
      video.pause();
      return;
    }
    play(video);
  }, [failed]);

  // One state update per animation frame at most, however many timeupdate events arrive.
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const pause = useCallback(() => ref.current?.pause(), []);

  const seek = useCallback(
    (seconds: number) => {
      const video = ref.current;
      if (!video) return;
      const at = clampTime(seconds, duration);
      video.currentTime = at;
      lastTime.current = at;
      setPosition(at);
      setEnded(false);
    },
    [duration],
  );

  /** Before a source change: the next source carries on from here (or from `at`), playing if it was (or as told). */
  const keepPlace = useCallback((at?: number, playing?: boolean) => {
    const video = ref.current;
    if (video) resume.current = { at: at ?? video.currentTime, play: playing ?? !video.paused };
  }, []);

  const handlers = {
    onLoadedMetadata: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      applySpeed(video);
      setFailed(false);
      const length = finite(video.duration);
      setDuration(length);
      setBuffered(bufferedEnd(video));
      const from = resume.current;
      resume.current = null;
      if (!from) return;
      const at = clampTime(from.at, length);
      video.currentTime = at;
      setPosition(at);
      if (from.play) play(video);
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      lastTime.current = video.currentTime;
      frame.current ??= requestAnimationFrame(() => {
        frame.current = null;
        setPosition(lastTime.current);
      });
      onTime(video.currentTime, video.duration);
    },
    onProgress: (event: SyntheticEvent<HTMLVideoElement>) => setBuffered(bufferedEnd(event.currentTarget)),
    onPlay: () => {
      setPlaying(true);
      setEnded(false);
      onPlay();
    },
    onPlaying: () => setWaiting(false),
    onWaiting: () => setWaiting(true),
    onCanPlay: () => setWaiting(false),
    onPause: () => setPlaying(false),
    onEnded: () => {
      setPlaying(false);
      setEnded(true);
      onEnded();
    },
    onError: () => {
      setPlaying(false);
      setWaiting(false);
      setFailed(true);
    },
  };

  return { ref, handlers, playing, failed, waiting, ended, position, duration, buffered, toggle, pause, seek, keepPlace };
}
