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

const finite = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * One Learnings video's playback: it plays once while its card is on screen,
 * pauses on a tap and stays paused until the next one, and reports where it is.
 * mWeb twin: useLearningPlayer.
 */
export function useTutorialPlayer({ url, isActive, muted, rate, onStarted, onWatched }: Args) {
  const player = useVideoPlayer(videoSourceUrl(url), (p) => {
    p.loop = false;
    p.muted = true;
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
  const report = useRef({ onStarted, onWatched });
  report.current = { onStarted, onWatched };

  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  useEffect(() => {
    player.playbackRate = rate;
  }, [player, rate]);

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
          if (!userPaused.current) player.play();
        }
      }),
      player.addListener('playingChange', ({ isPlaying }) => {
        setPlaying(isPlaying);
        if (isPlaying) setEnded(false);
      }),
      player.addListener('timeUpdate', ({ currentTime, bufferedPosition }) => {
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
      player.replaceAsync(videoSourceUrl(url)).catch(() => setFailed(true));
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
  }, [player, ended, failed, url]);

  const seek = useCallback(
    (seconds: number) => {
      player.currentTime = seconds;
      setPosition(seconds);
      setEnded(false);
    },
    [player],
  );

  return { player, playing, buffering, ended, failed, position, duration, buffered, toggle, seek };
}
