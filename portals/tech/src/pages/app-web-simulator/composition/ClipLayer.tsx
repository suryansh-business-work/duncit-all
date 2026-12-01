import type { CSSProperties } from 'react';
import { AbsoluteFill, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion';
import { BEZEL, CHROME, LIFT_SHADOW, unit } from './look';
import { fitBox, toFrames, toMs, transitionAt, type TimelineClip, type VideoRecording } from './timeline';

interface Props {
  clip: TimelineClip;
  recording: VideoRecording;
}

/**
 * The decoration drawn around a clip. It is never part of the recording, so it
 * is pulled outside the recording's own box: touches are placed by that box.
 */
function frameStyle(frame: TimelineClip['frame'], size: (share: number) => number): CSSProperties {
  if (frame === 'PHONE') return { borderRadius: size(52), border: `${size(14)}px solid ${BEZEL}`, boxShadow: LIFT_SHADOW, margin: -size(14) };
  if (frame === 'TABLET') return { borderRadius: size(34), border: `${size(18)}px solid ${BEZEL}`, boxShadow: LIFT_SHADOW, margin: -size(18) };
  if (frame === 'BROWSER') return { borderRadius: size(14), borderTop: `${size(40)}px solid ${CHROME}`, boxShadow: LIFT_SHADOW, marginTop: -size(40) };
  return {};
}

function enter(clip: TimelineClip, progress: number): CSSProperties {
  if (clip.transition === 'SLIDE') return { transform: `translateX(${(1 - progress) * 100}%)` };
  return { opacity: progress };
}

/** One piece of one recording, cropped, sped up and entered the way the timeline says. */
export function ClipLayer({ clip, recording }: Readonly<Props>) {
  const frame = useCurrentFrame();
  const video = useVideoConfig();
  const progress = transitionAt(clip, toMs(frame, video.fps));
  const box = fitBox(clip, recording, video);
  const crop = clip.crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const inner: CSSProperties = {
    position: 'absolute',
    width: `${100 / (crop.width || 1)}%`,
    height: `${100 / (crop.height || 1)}%`,
    left: `${(-crop.x / (crop.width || 1)) * 100}%`,
    top: `${(-crop.y / (crop.height || 1)) * 100}%`,
    objectFit: 'fill',
  };
  return (
    <AbsoluteFill style={enter(clip, progress)} data-testid={`clip-${clip.id}`}>
      <div style={{ position: 'absolute', overflow: 'hidden', boxSizing: 'content-box', ...box, ...frameStyle(clip.frame, (share) => unit(video, share)) }}>
        <OffthreadVideo
          src={recording.url}
          trimBefore={toFrames(clip.start_ms, video.fps)}
          trimAfter={toFrames(clip.end_ms, video.fps)}
          playbackRate={clip.speed}
          volume={clip.volume}
          style={inner}
        />
      </div>
    </AbsoluteFill>
  );
}
