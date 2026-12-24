import { formatTutorialDuration } from '@duncit/utils';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { fileNameFor, saveBlob } from './learningFiles';

/**
 * Saves the frame on screen as a PNG named after the video and the time.
 * False when the browser will not hand the picture over (a video fetched
 * without CORS taints the canvas) or has no picture yet.
 */
export async function captureFrame(video: HTMLVideoElement, title: string): Promise<boolean> {
  if (video.videoWidth <= 0 || video.videoHeight <= 0) return false;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) return false;
  try {
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    saveBlob(blob, fileNameFor(`${title} ${formatTutorialDuration(video.currentTime).replace(/:/g, '-')}`, 'png'));
    return true;
  } catch (error: unknown) {
    // A tainted canvas throws a SecurityError on read-back; the caller tells the viewer.
    LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'snapshot', { message: messageOf(error) });
    return false;
  }
}
