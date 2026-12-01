import { makeCancelSignal, renderMedia, selectComposition } from '@remotion/renderer';
import type { WorkerConfig } from '../config.ts';
import type { VideoRenderer } from './renderManager.ts';

/** Must match the id in portals/tech/src/pages/app-web-simulator/composition/remotion/RemotionRoot.tsx. */
export const COMPOSITION_ID = 'simulator';

const TIMEOUT_MS = 120_000;

/** Renders the bundled composition to an H.264 MP4. */
export function remotionRenderer(config: Pick<WorkerConfig, 'compositionDir' | 'renderBrowser'>): VideoRenderer {
  const browser = {
    browserExecutable: config.renderBrowser || null,
    chromeMode: 'headless-shell' as const,
    timeoutInMilliseconds: TIMEOUT_MS,
  };
  return {
    async render({ props, crf, out, onProgress, signal }) {
      const { cancelSignal, cancel } = makeCancelSignal();
      signal.addEventListener('abort', cancel, { once: true });
      // A job dropped before this point never fires the event again.
      if (signal.aborted) cancel();
      const composition = await selectComposition({ serveUrl: config.compositionDir, id: COMPOSITION_ID, inputProps: props, ...browser });
      await renderMedia({
        serveUrl: config.compositionDir,
        composition,
        inputProps: props,
        codec: 'h264',
        crf,
        outputLocation: out,
        // Half the cores this container has, and at least one: a fixed number above that is refused outright.
        concurrency: null,
        onProgress: ({ progress }) => onProgress(progress),
        cancelSignal,
        ...browser,
      });
    },
  };
}
