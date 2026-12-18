import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import type { CameraCredentials } from '../lan/rtsp';
import { problemOfOpenError, retriesAlone, retryDelay, type StreamProblem } from './networkCamera';

/**
 * - `idle`: not opened (the app is in the background, or counting is off);
 * - `connecting`: opening;
 * - `streaming`: pictures are coming;
 * - `reconnecting`: it dropped and is tried again by itself;
 * - `error`: stopped for a reason waiting cannot fix (see retriesAlone).
 */
export type StreamState = 'idle' | 'connecting' | 'streaming' | 'reconnecting' | 'error';

export interface RtspStreamView {
  state: StreamState;
  problem: StreamProblem | null;
  /** Open it again now (after the staff fixed the password, or stopped another camera). */
  retry: () => void;
}

const logProblem = (problem: StreamProblem) =>
  logs.mobileApp.warn('venue-smart', 'networkStream', { problem });

/**
 * One network camera's stream while `active`: opened with the sign-in from
 * this phone's secure store (handed to the module in memory, never logged),
 * reopened after a drop with a growing wait (2 s, 4 s … 30 s), and closed when
 * it stops being needed. Only the reason a stream stopped is ever logged.
 */
export function useRtspStream(
  frames: RtspFramesModule,
  id: string,
  url: string,
  credentials: CameraCredentials,
  active: boolean,
  fps: number,
): RtspStreamView {
  const [state, setState] = useState<StreamState>('idle');
  const [problem, setProblem] = useState<StreamProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const drops = useRef(0);
  const openFps = useRef(fps);
  openFps.current = fps;

  useEffect(() => {
    if (!active) {
      setState('idle');
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = frames.addListener('onStreamState', (event) => {
      if (event.id !== id || event.state === 'connecting') return;
      if (event.state === 'streaming') {
        drops.current = 0;
        setProblem(null);
        setState('streaming');
        return;
      }
      const why = event.problem ?? 'failed';
      frames.close(id);
      logProblem(why);
      setProblem(why);
      if (!retriesAlone(why)) {
        setState('error');
        return;
      }
      setState('reconnecting');
      timer = setTimeout(() => setAttempt((count) => count + 1), retryDelay(drops.current));
      drops.current += 1;
    });
    setState((now) => (now === 'reconnecting' ? now : 'connecting'));
    try {
      frames.open(id, url, credentials.username, credentials.password, openFps.current);
    } catch (error) {
      const why = problemOfOpenError(error);
      logProblem(why);
      setProblem(why);
      setState('error');
    }
    return () => {
      subscription.remove();
      clearTimeout(timer);
      frames.close(id);
    };
  }, [frames, id, url, credentials, active, attempt]);

  // The rate follows the battery and the model's pace while the stream runs.
  useEffect(() => {
    frames.setFps(id, fps);
  }, [frames, id, fps]);

  const retry = useCallback(() => {
    drops.current = 0;
    setProblem(null);
    setAttempt((count) => count + 1);
  }, []);

  return { state, problem, retry };
}
