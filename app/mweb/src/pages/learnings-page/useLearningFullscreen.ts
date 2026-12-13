import { useCallback, useEffect, useState, type RefObject } from 'react';
import { logs } from '@duncit/logs';

/** iPhone Safari has no element full screen — only the video's own, under a prefixed name. */
type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const canGoFullscreen = () =>
  document.fullscreenEnabled === true || typeof (HTMLVideoElement.prototype as WebkitVideo).webkitEnterFullscreen === 'function';

const failed = (error: unknown) => logs.mWeb.warn('LearningsPage', 'fullscreen', { error });

/**
 * Full screen for one Learnings card. The whole stage goes full screen — video,
 * subtitles and controls — so nothing changes but the size; where only the
 * video can (iPhone), the video does. Native twin: TutorialReel's VideoView.enterFullscreen.
 */
export function useLearningFullscreen(stage: RefObject<HTMLElement | null>, video: RefObject<HTMLVideoElement | null>) {
  // Read after mount: the page also renders on the server, where there is no document.
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    setSupported(canGoFullscreen());
    const onChange = () => setActive(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [stage]);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(failed);
      return;
    }
    if (document.fullscreenEnabled) {
      stage.current?.requestFullscreen().catch(failed);
      return;
    }
    const element: WebkitVideo | null = video.current;
    element?.webkitEnterFullscreen?.();
  }, [stage, video]);

  return { supported, active, toggle };
}
