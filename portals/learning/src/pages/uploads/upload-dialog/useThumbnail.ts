import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { uploadImageToImagekit, useUploadCaps } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { LEARNING_PORTAL_LOGGER } from '../../../lib/learning';
import { captureVideoFrame, frameTime } from '../mediaProbe';
import { imageFileProblem, messageOf, UPLOAD_FOLDER, UPLOAD_SURFACE, UPLOADS_LOG_PAGE } from '../uploadRules';

/**
 * The thumbnail: an image the person picks, or a frame taken from the video
 * they just chose. Either way it ends up in storage and the hook hands back
 * its link (or null, with `error` saying why).
 */
export function useThumbnail() {
  const client = useApolloClient();
  const { t } = useTranslation();
  const caps = useUploadCaps(UPLOAD_SURFACE);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      setError(null);
      const problem = imageFileProblem(file, caps, t);
      if (problem) {
        setError(problem);
        return null;
      }
      setUploading(true);
      let url: string | null = null;
      try {
        const stored = await uploadImageToImagekit(client, file, { folder: UPLOAD_FOLDER, surface: UPLOAD_SURFACE });
        url = stored.url;
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'thumbnailUpload', { message: messageOf(cause) });
        setError(t('learning.uploads.thumbnailFailed'));
      } finally {
        setUploading(false);
      }
      return url;
    },
    [caps, client, t],
  );

  /** A frame of a video file that is in the browser, then the same upload as a picked image. */
  const fromVideo = useCallback(
    async (video: Blob, durationSec: number): Promise<string | null> => {
      setError(null);
      setUploading(true);
      const frame = await captureVideoFrame(video, frameTime(durationSec), 'thumbnail.jpg');
      setUploading(false);
      if (!frame) {
        setError(t('learning.uploads.frameFailed'));
        return null;
      }
      return upload(frame);
    },
    [t, upload],
  );

  return { uploading, error, upload, fromVideo };
}
