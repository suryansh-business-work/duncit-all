import { Composition } from 'remotion';
import { SimulatorVideo } from '../SimulatorVideo';
import { timelineFrames, type VideoProps } from '../timeline';

/** Remotion asks for props before it is given any; the real ones arrive with the render. */
export const EMPTY_PROPS: VideoProps = {
  timeline: {
    width: 1080,
    height: 1920,
    fps: 30,
    background: '#101014',
    clips: [],
    texts: [],
    zooms: [],
    blurs: [],
    images: [],
    audio: [],
    captions: { enabled: false, style: 'BOX', language: 'en', cues: [] },
    touches: { enabled: false, color: '#F82C2E' },
    brand: {
      color: '#F82C2E',
      watermark: false,
      intro: { enabled: false, title: '', subtitle: '', duration_ms: 2000 },
      outro: { enabled: false, title: '', subtitle: '', duration_ms: 2000 },
    },
    markers: [],
  },
  recordings: [],
  assets: [],
};

/** The size and length of a video are its timeline's own. */
export function videoMetadata({ timeline }: VideoProps) {
  return { width: timeline.width, height: timeline.height, fps: timeline.fps, durationInFrames: timelineFrames(timeline) };
}

/** The one composition the render worker opens (simulator/src/render/remotion.ts names it). */
export function RemotionRoot() {
  return <Composition id="simulator" component={SimulatorVideo} defaultProps={EMPTY_PROPS} {...videoMetadata(EMPTY_PROPS)} calculateMetadata={({ props }) => videoMetadata(props)} />;
}
