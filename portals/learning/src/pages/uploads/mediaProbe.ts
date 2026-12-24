/**
 * Reading a video file in the browser: how long it is, and a still of it for
 * the thumbnail. The element and canvas come in as arguments so a test can
 * hand in plain objects; by default they are the real ones.
 */
type VideoHandler = ((event: Event) => unknown) | null;

export type VideoElementLike = Pick<HTMLVideoElement, 'duration' | 'videoWidth' | 'videoHeight' | 'preload' | 'currentTime' | 'src' | 'removeAttribute'> & {
  onloadedmetadata: VideoHandler;
  onseeked: VideoHandler;
  onerror: VideoHandler;
};

export interface CanvasLike {
  width: number;
  height: number;
  getContext: (kind: '2d') => { drawImage: (source: never, x: number, y: number, width: number, height: number) => void } | null;
  toBlob: (callback: (blob: Blob | null) => void, type: string, quality: number) => void;
}

export interface MediaFactory {
  video: () => VideoElementLike;
  canvas: () => CanvasLike;
}

const realFactory: MediaFactory = {
  video: () => document.createElement('video'),
  canvas: () => document.createElement('canvas'),
};

/** Where in the video the thumbnail frame is taken: a tenth of the way in, never past ten seconds. */
export const frameTime = (durationSec: number): number => Math.max(0, Math.min(durationSec * 0.1, 10));

/** Opens the file in a hidden video and waits for its metadata; null when the browser cannot play it. */
function openVideo(file: Blob, media: MediaFactory): Promise<{ video: VideoElementLike; release: () => void } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = media.video();
    const release = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => resolve({ video, release });
    video.onerror = () => {
      release();
      resolve(null);
    };
    video.src = url;
  });
}

/** The length of a video file in whole seconds, or null when the browser cannot read it. */
export async function readVideoDuration(file: Blob, media: MediaFactory = realFactory): Promise<number | null> {
  const opened = await openVideo(file, media);
  if (!opened) return null;
  const seconds = Number.isFinite(opened.video.duration) ? Math.round(opened.video.duration) : null;
  opened.release();
  return seconds;
}

/** A JPEG still of the video at `atSec`, named `fileName`; null when the browser cannot draw one. */
export async function captureVideoFrame(file: Blob, atSec: number, fileName: string, media: MediaFactory = realFactory): Promise<File | null> {
  const opened = await openVideo(file, media);
  if (!opened) return null;
  const { video, release } = opened;
  let failed = false;
  const seeked = new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    video.onerror = () => {
      failed = true;
      resolve();
    };
  });
  video.currentTime = atSec;
  await seeked;
  if (failed) {
    release();
    return null;
  }
  const canvas = media.canvas();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  context?.drawImage(video as never, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  release();
  return context && blob ? new File([blob], fileName, { type: 'image/jpeg' }) : null;
}
