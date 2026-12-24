import { useCallback, useEffect, useState, type RefObject } from 'react';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';

interface Args {
  /** The box that goes full screen: the video with its controls and subtitles. */
  frameRef: RefObject<HTMLElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Said when the browser refuses (the viewer is told; the log has the reason). */
  onFailed: (what: 'fullscreen' | 'pip') => void;
}

type WithWebkitFullscreen = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/** Full screen (of the whole frame, so the controls stay) and picture-in-picture (of the video). */
export function useLearningDisplay({ frameRef, videoRef, onFailed }: Args) {
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const pipSupported = typeof document !== 'undefined' && document.pictureInPictureEnabled === true;

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement !== null && document.fullscreenElement === frameRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [frameRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const enter = () => setPip(true);
    const leave = () => setPip(false);
    video.addEventListener('enterpictureinpicture', enter);
    video.addEventListener('leavepictureinpicture', leave);
    return () => {
      video.removeEventListener('enterpictureinpicture', enter);
      video.removeEventListener('leavepictureinpicture', leave);
    };
  }, [videoRef]);

  const toggleFullscreen = useCallback(async () => {
    const frame = frameRef.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame?.requestFullscreen) await frame.requestFullscreen();
      else (videoRef.current as WithWebkitFullscreen | null)?.webkitEnterFullscreen?.();
    } catch (error: unknown) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'fullscreen', { message: messageOf(error) });
      onFailed('fullscreen');
    }
  }, [frameRef, videoRef, onFailed]);

  const togglePip = useCallback(async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await videoRef.current?.requestPictureInPicture();
    } catch (error: unknown) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'pip', { message: messageOf(error) });
      onFailed('pip');
    }
  }, [videoRef, onFailed]);

  return { fullscreen, pip, pipSupported, toggleFullscreen, togglePip };
}
