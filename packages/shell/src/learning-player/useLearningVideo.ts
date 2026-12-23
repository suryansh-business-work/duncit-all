import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { clampTime } from '@duncit/utils';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';

interface Args {
  /** Playback speed (PLAYBACK_RATES). */
  rate: number;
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

/**
 * One Learning's `<video>`: play / pause, the playhead, seeking and the speed.
 * The player is mounted once per Learning (keyed on its id), so a new video
 * starts from nothing; `keepPlace` before an audio-language switch makes the
 * other recording carry on from the same second, playing if it was.
 */
export function useLearningVideo({ rate, onPlay, onTime, onEnded }: Args) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const resume = useRef<{ at: number; play: boolean } | null>(null);

  // A new source (another language) resets playbackRate to the default rate, so both are set.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
  }, [rate]);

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

  const seek = useCallback(
    (seconds: number) => {
      const video = ref.current;
      if (!video) return;
      const at = clampTime(seconds, duration);
      video.currentTime = at;
      setPosition(at);
    },
    [duration],
  );

  const keepPlace = useCallback(() => {
    const video = ref.current;
    if (video) resume.current = { at: video.currentTime, play: !video.paused };
  }, []);

  const handlers = {
    onLoadedMetadata: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      setDuration(finite(video.duration));
      const from = resume.current;
      resume.current = null;
      if (!from) return;
      video.currentTime = from.at;
      setPosition(from.at);
      if (from.play) play(video);
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      setPosition(video.currentTime);
      onTime(video.currentTime, video.duration);
    },
    onPlay: () => {
      setPlaying(true);
      onPlay();
    },
    onPause: () => setPlaying(false),
    onEnded: () => {
      setPlaying(false);
      onEnded();
    },
    onError: () => {
      setPlaying(false);
      setFailed(true);
    },
  };

  return { ref, handlers, playing, failed, position, duration, toggle, seek, keepPlace };
}
