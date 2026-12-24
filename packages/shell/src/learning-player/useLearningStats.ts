import { useEffect, useState, type RefObject } from 'react';

export interface LearningStats {
  /** "1280 × 720", or empty before the video has a picture. */
  resolution: string;
  droppedFrames: number;
  totalFrames: number;
  /** Seconds loaded ahead of the playhead. */
  bufferAhead: number;
}

const NO_STATS: LearningStats = { resolution: '', droppedFrames: 0, totalFrames: 0, bufferAhead: 0 };

export function readStats(video: HTMLVideoElement): LearningStats {
  const quality = video.getVideoPlaybackQuality?.();
  const ranges = video.buffered;
  let ahead = 0;
  for (let index = 0; index < ranges.length; index += 1) {
    if (ranges.start(index) <= video.currentTime && video.currentTime <= ranges.end(index)) ahead = ranges.end(index) - video.currentTime;
  }
  return {
    resolution: video.videoWidth > 0 ? `${video.videoWidth} × ${video.videoHeight}` : '',
    droppedFrames: quality?.droppedVideoFrames ?? 0,
    totalFrames: quality?.totalVideoFrames ?? 0,
    bufferAhead: Math.round(ahead * 10) / 10,
  };
}

/** The playback numbers for the stats overlay, read once a second while it is open. */
export function useLearningStats(videoRef: RefObject<HTMLVideoElement | null>, open: boolean): LearningStats {
  const [stats, setStats] = useState<LearningStats>(NO_STATS);

  useEffect(() => {
    const video = videoRef.current;
    if (!open || !video) return undefined;
    const read = () => setStats(readStats(video));
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, [open, videoRef]);

  return stats;
}
