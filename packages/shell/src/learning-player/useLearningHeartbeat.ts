import { useEffect, useRef, useState, type RefObject } from 'react';
import { useMutation } from '@apollo/client/react';
import type { TutorialLanguageCode } from '@duncit/utils';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from './learning';
import {
  BEAT_INTERVAL_MS,
  MAX_BEAT_FAILURES,
  buildBeat,
  hiddenMsAt,
  newSessionId,
  withVisibility,
  type BeatWindow,
  type HiddenClock,
} from './learningHeartbeat';
import { REPORT_LEARNING_HEARTBEAT, type ReportLearningHeartbeatData } from './queries';

export interface LearningHeartbeatOptions {
  /** The player's `<video>`: the beats read its playhead, speed and volume. */
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The recording being watched (the other language is its own row). */
  tutorialId: string;
  language?: TutorialLanguageCode;
  /** Off for a viewer who is not counted (a preview). */
  enabled?: boolean;
  intervalMs?: number;
  /** Already finished before this visit: the check mark shows at once. */
  alreadyCompleted?: boolean;
  /** Called once, when the server says this video is now completed. */
  onCompleted?: (tutorialId: string) => void;
}

/**
 * Tells the server how the viewer watches: a beat about every 5 s while the
 * video plays, and one when it pauses, ends, changes speed or is left. A seek is
 * said on the beat after it. A failed beat is logged and never touches playback;
 * after a few in a row the beats stop. `completed` turns true when the server
 * (never the player) says the video is done.
 */
export function useLearningHeartbeat({ videoRef, tutorialId, language, enabled = true, intervalMs = BEAT_INTERVAL_MS, alreadyCompleted = false, onCompleted }: LearningHeartbeatOptions) {
  const [report] = useMutation<ReportLearningHeartbeatData>(REPORT_LEARNING_HEARTBEAT);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const session = useRef(newSessionId());
  const seq = useRef(0);
  const failures = useRef(0);
  // Each video is announced as completed once, however many later beats say so again.
  const announced = useRef(new Set<string>(alreadyCompleted ? [tutorialId] : []));
  const callback = useRef(onCompleted);
  callback.current = onCompleted;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !enabled) return undefined;
    let alive = true;
    let clock: HiddenClock = { total: 0, since: document.hidden ? Date.now() : null };
    let lastPosition = video.currentTime;
    let seek: { from: number; to: number } | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let playing = !video.paused;
    const windowNow = (position: number): BeatWindow => ({ position, wallAt: Date.now(), hiddenMs: hiddenMsAt(clock, Date.now()) });
    let since = windowNow(video.currentTime);

    const send = (position: number, ended: boolean) => {
      const now = windowNow(position);
      const beat = failures.current >= MAX_BEAT_FAILURES ? null : buildBeat(since, now, { tutorialId, sessionId: session.current, seq: seq.current + 1, speed: video.playbackRate, muted: video.muted || video.volume === 0, language, ended, seek });
      since = now;
      if (!beat) return;
      seq.current += 1;
      seek = null;
      report({ variables: { input: beat } })
        .then(({ data }) => {
          failures.current = 0;
          if (!alive || !data?.reportLearningHeartbeat.completed) return;
          setDone((ids) => (ids.has(tutorialId) ? ids : new Set(ids).add(tutorialId)));
          if (announced.current.has(tutorialId)) return;
          announced.current.add(tutorialId);
          callback.current?.(tutorialId);
        })
        .catch((error: unknown) => {
          failures.current += 1;
          LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'heartbeat', { message: messageOf(error), failures: failures.current });
        });
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onPlay = () => {
      playing = true;
      since = windowNow(video.currentTime);
      stop();
      timer = setInterval(() => send(video.currentTime, false), intervalMs);
    };
    const onPause = () => {
      playing = false;
      stop();
      send(video.currentTime, false);
    };
    const onEnded = () => {
      playing = false;
      stop();
      send(video.currentTime, true);
    };
    const onSeeking = () => {
      send(lastPosition, false);
      seek = { from: lastPosition, to: video.currentTime };
      since = windowNow(video.currentTime);
    };
    const onRateChange = () => {
      send(video.currentTime, false);
    };
    const onTime = () => {
      lastPosition = video.currentTime;
    };
    const onVisibility = () => {
      clock = withVisibility(clock, document.hidden, Date.now());
    };
    const events: [string, () => void][] = [
      ['play', onPlay],
      ['pause', onPause],
      ['ended', onEnded],
      ['seeking', onSeeking],
      ['ratechange', onRateChange],
      ['timeupdate', onTime],
    ];
    events.forEach(([name, handler]) => video.addEventListener(name, handler));
    document.addEventListener('visibilitychange', onVisibility);
    if (!video.paused) onPlay();
    return () => {
      stop();
      // The source may already be a new one, so the last playhead the video told is the one to go by.
      if (playing || seek) send(lastPosition, false);
      alive = false;
      events.forEach(([name, handler]) => video.removeEventListener(name, handler));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [videoRef, tutorialId, language, enabled, intervalMs, report]);

  return { completed: alreadyCompleted || done.has(tutorialId) };
}
