import { useCallback, useMemo } from 'react';
import type { PlayerRef } from '@remotion/player';
import { contentLength, introLength, timelineFrames, toFrames, toMs, type Timeline } from '../../../composition/timeline';
import { clamp } from '../edits';

/** The place on the timeline a frame of the video shows. The intro and outro are outside the content, so they read as its ends. */
export function contentMsAt(timeline: Timeline, frame: number): number {
  return clamp(toMs(frame, timeline.fps) - introLength(timeline), 0, contentLength(timeline));
}

/** Moving about in the video, in content time. Read when it is asked for, so nothing is redrawn while it plays. */
export function useSeek(player: PlayerRef | null, timeline: Timeline) {
  const now = useCallback(() => contentMsAt(timeline, player?.getCurrentFrame() ?? 0), [player, timeline]);
  const toFrame = useCallback((frame: number) => player?.seekTo(clamp(frame, 0, timelineFrames(timeline) - 1)), [player, timeline]);
  const to = useCallback((ms: number) => toFrame(toFrames(ms + introLength(timeline), timeline.fps)), [timeline, toFrame]);
  const step = useCallback((frames: number) => toFrame((player?.getCurrentFrame() ?? 0) + frames), [player, toFrame]);
  const toggle = useCallback(() => player?.toggle(), [player]);
  return useMemo(() => ({ now, to, step, toggle }), [now, step, to, toggle]);
}

export type Seek = ReturnType<typeof useSeek>;
