import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { directUploadToImagekit, useUploadCaps } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { LEARNING_PORTAL_LOGGER } from '../../../lib/learning';
import { readVideoDuration } from '../mediaProbe';
import { messageOf, UPLOAD_FOLDER, UPLOAD_SURFACE, UPLOADS_LOG_PAGE, videoFileProblem, videoHint } from '../uploadRules';

export type FileStage = 'idle' | 'reading' | 'uploading';

/** A video that is in storage: where it is, how long it plays, how big it is. */
export interface UploadedVideo {
  url: string;
  durationSec: number;
  sizeBytes: number;
  /** The file itself, kept so a thumbnail can be taken from it. */
  file: File;
}

/**
 * Picking a video: check it against the admin's Upload Settings, read its
 * length in the browser (the server cannot), then stream it to storage with
 * progress. Every refusal comes back as a sentence in `error`.
 */
export function useVideoFile() {
  const client = useApolloClient();
  const { t } = useTranslation();
  const caps = useUploadCaps(UPLOAD_SURFACE);
  const [stage, setStage] = useState<FileStage>('idle');
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const pick = useCallback(
    async (file: File): Promise<UploadedVideo | null> => {
      setError(null);
      const problem = videoFileProblem(file, caps, t);
      if (problem) {
        setError(problem);
        return null;
      }
      setStage('reading');
      let uploaded: UploadedVideo | null = null;
      try {
        const durationSec = await readVideoDuration(file);
        if (durationSec === null) {
          setError(t('learning.uploads.videoUnreadable'));
        } else {
          setPct(0);
          setStage('uploading');
          const url = await directUploadToImagekit(client, file, UPLOAD_FOLDER, setPct, UPLOAD_SURFACE);
          uploaded = { url, durationSec, sizeBytes: file.size, file };
        }
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'videoUpload', { message: messageOf(cause) });
        setError(t('learning.uploads.uploadFailed'));
      } finally {
        setStage('idle');
      }
      return uploaded;
    },
    [caps, client, t],
  );

  return { stage, pct, error, pick, hint: videoHint(caps, t) };
}
