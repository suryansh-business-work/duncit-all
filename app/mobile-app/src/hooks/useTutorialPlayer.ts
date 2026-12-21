import { useCallback, useEffect, useRef, useState } from 'react';
import { useVideoPlayer } from 'expo-video';
import {
  bufferedFraction,
  hasStartedTutorial,
  hasWatchedEnough,
  videoSourceUrl,
} from '@duncit/utils';

interface Args {
  url: string;
  /** The card on screen — the only one that plays. */
  isActive: boolean;
  muted: boolean;
  /** Playback speed (PLAYBACK_RATES). */
  rate: number;
  onStarted: () => void;
  onWatched: () => void;
}

/** The volume a video plays at: the phone's own keys set the loudness. */
const FULL_VOLUME = 1;

/** How far before the kept position a time report is still the new file starting up, in seconds. */
const RESUME_SLACK_SEC = 1;

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * One Learnings video's playback: it plays once while its card is on screen,
 * pauses on a tap and stays paused until the next one, and reports where it is.
 * A new `url` is the same video in another language: it carries on from the same second.
 * mWeb twin: useLearningPlayer.
 */
export function useTutorialPlayer({ url, isActive, muted, rate, onStarted, onWatched }: Args) {
  const source = videoSourceUrl(url);
  // One player for the card's life: a new source would build a new one and lose the position.
  const [firstSource] = useState(source);
  const player = useVideoPlayer(firstSource, (p) => {
    p.loop = false;
    // The wish itself, never "muted, then unmuted": Android applies the two late and out of
    // order, and the video then plays on with its volume stuck at zero.
    p.muted = muted;
  });
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  // A tap that paused it: the card coming back on screen must not undo that.
  const userPaused = useRef(false);
  const loaded = useRef(source);
  // Where a language change carries on; time reports before it are the new file starting up.
  const resumeAt = useRef<number | null>(null);
  const active = useRef(isActive);
  active.current = isActive;
  const report = useRef({ onStarted, onWatched });
  report.current = { onStarted, onWatched };

  useEffect(() => {
    player.muted = muted;
    // Android keeps the lowered volume after another app's sound; coming on screen puts it back.
    if (!muted) player.volume = FULL_VOLUME;
  }, [player, muted, isActive]);

  useEffect(() => {
    player.playbackRate = rate;
  }, [player, rate]);

  useEffect(() => {
    if (loaded.current === source) return;
    loaded.current = source;
    // Changed again before the first one had loaded: that one's place still counts.
    const at = resumeAt.current ?? (ended ? 0 : player.currentTime);
    if (ended) userPaused.current = false;
    resumeAt.current = at;
    player.pause();
    setPosition(at);
    setEnded(false);
    setFailed(false);
    setBuffering(true);
    player
      .replaceAsync(source)
      .then(() => {
        // Changed again meanwhile: the newer file does this.
        if (loaded.current !== source) return;
        player.currentTime = at;
        if (active.current && !userPaused.current) player.play();
      })
      .catch(() => {
        setBuffering(false);
        setFailed(true);
      });
  }, [player, source, ended]);

  useEffect(() => {
    if (!isActive) {
      userPaused.current = false;
      player.pause();
      return undefined;
    }
    player.timeUpdateEventInterval = 0.5;
    player.play();
    const subscriptions = [
      // The remote source may still be loading when the card becomes active.
      player.addListener('statusChange', ({ status }) => {
        setBuffering(status === 'loading');
        setFailed(status === 'error');
        if (status === 'readyToPlay') {
          setDuration(finite(player.duration));
          if (resumeAt.current !== null) player.currentTime = resumeAt.current;
          if (!userPaused.current) player.play();
        }
      }),
      player.addListener('playingChange', ({ isPlaying }) => {
        setPlaying(isPlaying);
        if (isPlaying) {
          setEnded(false);
          setBuffering(false);
        }
      }),
      player.addListener('volumeChange', ({ volume }) => {
        if (volume < FULL_VOLUME && !player.muted) player.volume = FULL_VOLUME;
      }),
      player.addListener('timeUpdate', ({ currentTime, bufferedPosition }) => {
        if (resumeAt.current !== null && currentTime < resumeAt.current - RESUME_SLACK_SEC) return;
        resumeAt.current = null;
        setPosition(currentTime);
        setDuration(finite(player.duration));
        // How far it has loaded past the playhead; an unknown (or web) value draws no loaded part.
        setBuffered(
          bufferedFraction(
            [{ start: currentTime, end: bufferedPosition }],
            player.duration,
            currentTime,
          ),
        );
        if (hasStartedTutorial(currentTime)) report.current.onStarted();
        if (hasWatchedEnough(currentTime, player.duration)) report.current.onWatched();
      }),
      player.addListener('playToEnd', () => {
        userPaused.current = true;
        setPlaying(false);
        setEnded(true);
        report.current.onWatched();
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [player, isActive]);

  const toggle = useCallback(() => {
    // A failed source stays failed until it is loaded again.
    if (failed) {
      setFailed(false);
      player.replaceAsync(source).catch(() => setFailed(true));
      return;
    }
    if (player.playing) {
      userPaused.current = true;
      player.pause();
      return;
    }
    userPaused.current = false;
    if (ended) player.replay();
    player.play();
  }, [player, ended, failed, source]);

  const seek = useCallback(
    (seconds: number) => {
      resumeAt.current = null;
      player.currentTime = seconds;
      setPosition(seconds);
      setEnded(false);
    },
    [player],
  );

  return { player, playing, buffering, ended, failed, position, duration, buffered, toggle, seek };
}
