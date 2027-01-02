import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { saveErrorMessage } from '@duncit/tutorial-form';
import { LEARNING_PORTAL_LOGGER } from '../../../lib/learning';
import { CREATE_LEARNING_VIDEO, SAVE_LEARNING_CAPTIONS, UPDATE_LEARNING_VIDEO } from '../queries';
import type { LearningVideoRow } from '../types';
import { messageOf, UPLOADS_LOG_PAGE } from '../uploadRules';
import type { CaptionsDraft } from './useCaptionsFile';
import { toVideoInput, type VideoFormOutput } from './video.types';

interface Options {
  video?: LearningVideoRow;
  onSaved?: () => void;
}

/**
 * Saves the video, then its captions. A refused video says why and nothing is
 * kept; a video that was saved but whose captions were not says exactly that,
 * because the video is there and the captions can be added by editing it.
 */
export function useSaveVideo({ video, onSaved }: Readonly<Options>) {
  const client = useApolloClient();
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveCaptions = useCallback(
    async (id: string, language: string, captions: CaptionsDraft): Promise<boolean> => {
      try {
        await client.mutate({ mutation: SAVE_LEARNING_CAPTIONS, variables: { owner_id: id, language, cues: captions.cues } });
        return true;
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'captionsSave', { message: messageOf(cause) });
        notifyError(t('learning.uploads.captionsSaveFailed'));
        return false;
      }
    },
    [client, t],
  );

  const save = useCallback(
    async (values: VideoFormOutput, captions: CaptionsDraft | null): Promise<boolean> => {
      setSaving(true);
      setError(null);
      let saved = false;
      try {
        const input = toVideoInput(values);
        let id = video?.id;
        if (id) {
          await client.mutate({ mutation: UPDATE_LEARNING_VIDEO, variables: { tutorial_id: id, input } });
        } else {
          const { data } = await client.mutate<{ createTutorial: { id: string } }>({ mutation: CREATE_LEARNING_VIDEO, variables: { input } });
          if (!data) throw new Error('learning-no-answer');
          id = data.createTutorial.id;
        }
        const captionsKept = captions ? await saveCaptions(id, values.language, captions) : true;
        if (captionsKept) notifySuccess(t(video ? 'learning.uploads.updated' : 'learning.uploads.created'));
        onSaved?.();
        saved = true;
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'videoSave', { message: messageOf(cause) });
        setError(saveErrorMessage(cause, t('learning.uploads.saveFailed')));
      } finally {
        setSaving(false);
      }
      return saved;
    },
    [client, onSaved, saveCaptions, t, video],
  );

  return { saving, error, save, reset: () => setError(null) };
}
