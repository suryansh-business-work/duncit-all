import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { graphParams, isNeutralAudio, type AudioSettings } from './learningAudio';
import { audioContextCtor, audioGraphFor, type AudioGraph } from './learningAudioGraph';

export type AudioFxProblem = 'unsupported' | 'cors';

interface Args {
  videoRef: RefObject<HTMLVideoElement | null>;
  settings: AudioSettings;
  /** 0..3. */
  volume: number;
  /** Carries the next source on from here (the player's `keepPlace`). */
  keepPlace: (at?: number, playing?: boolean) => void;
  /** Told once when the sound filters cannot be used on this video. */
  onUnavailable: (problem: AudioFxProblem) => void;
}

const sameOrigin = (url: string): boolean => {
  try {
    return new URL(url, globalThis.location.href).origin === globalThis.location.origin;
  } catch {
    return false;
  }
};

/**
 * Volume above 100 % and the sound filters, through one Web Audio graph on the
 * `<video>`. Nothing is built until a setting needs it, and then only after the
 * viewer's own action (the controls), so the browser's autoplay rules hold. A
 * video from another origin must be fetched with CORS before its sound can be
 * touched: the element is reloaded once, in place, and if the host refuses, the
 * filters are marked unavailable and the video plays on as it was.
 */
export function useLearningAudioFx({ videoRef, settings, volume, keepPlace, onUnavailable }: Args) {
  const graph = useRef<AudioGraph | null>(null);
  const building = useRef(false);
  const [problem, setProblem] = useState<AudioFxProblem | null>(null);
  const latest = useRef({ settings, volume, onUnavailable, keepPlace });
  latest.current = { settings, volume, onUnavailable, keepPlace };

  const give = useCallback((reason: AudioFxProblem) => {
    setProblem(reason);
    latest.current.onUnavailable(reason);
  }, []);

  const tune = useCallback(() => {
    graph.current?.apply(graphParams(latest.current.settings, latest.current.volume));
  }, []);

  const resume = useCallback(() => {
    graph.current?.resume().catch((error: unknown) => LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'audioResume', { message: messageOf(error) }));
  }, []);

  const build = useCallback(
    (video: HTMLVideoElement) => {
      try {
        graph.current = audioGraphFor(video);
      } catch (error: unknown) {
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'audioGraph', { message: messageOf(error) });
        give('unsupported');
        return;
      }
      tune();
      resume();
    },
    [give, resume, tune],
  );

  /** Fetch the video with CORS, then build; a refusal puts the video back as it was. */
  const reloadWithCors = useCallback(
    (video: HTMLVideoElement) => {
      const at = video.currentTime;
      const playing = !video.paused;
      const settle = (ok: boolean) => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onFailed);
        building.current = false;
        if (ok) return build(video);
        video.removeAttribute('crossorigin');
        latest.current.keepPlace(at, playing);
        video.load();
        give('cors');
      };
      const onLoaded = () => settle(true);
      const onFailed = () => settle(false);
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onFailed);
      latest.current.keepPlace(at, playing);
      video.crossOrigin = 'anonymous';
      video.load();
    },
    [build, give],
  );

  const needed = !isNeutralAudio(settings, volume);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (graph.current) return tune();
    if (!needed || building.current || problem) return;
    if (!audioContextCtor()) return give('unsupported');
    if (video.crossOrigin === 'anonymous' || sameOrigin(video.currentSrc || video.src)) return build(video);
    building.current = true;
    reloadWithCors(video);
  }, [needed, settings, volume, problem, videoRef, build, give, reloadWithCors, tune]);

  useEffect(() => {
    const video = videoRef.current;
    video?.addEventListener('play', resume);
    return () => video?.removeEventListener('play', resume);
  }, [videoRef, resume]);

  return { problem };
}
