import { useCallback, useState } from 'react';
import { makeCaptionCuesSchema, type CaptionCueMessages } from '@duncit/forms/schemas';
import { useTranslation, type Translate } from '@duncit/shell';
import { CAPTION_CUE_MAX_CHARS, CAPTION_MAX_CUES, parseVtt } from '@duncit/utils';
import type { CaptionCue } from '@duncit/utils';
import { LEARNING_PORTAL_LOGGER } from '../../../lib/learning';
import { messageOf, UPLOADS_LOG_PAGE } from '../uploadRules';

/** The caption rules' sentences, from this console's own `learning.uploads.*` (the editor's are Website-console copy). */
export const captionMessages = (t: Translate): CaptionCueMessages => ({
  startInvalid: t('learning.uploads.captionErrStart'),
  endAfterStart: t('learning.uploads.captionErrEnd'),
  textRequired: t('learning.uploads.captionErrText'),
  textTooLong: t('learning.uploads.captionErrTextMax', { vars: { max: CAPTION_CUE_MAX_CHARS } }),
  tooMany: t('learning.uploads.captionErrTooMany', { vars: { max: CAPTION_MAX_CUES } }),
  outOfOrder: t('learning.uploads.captionErrOrder'),
  overlap: t('learning.uploads.captionErrOverlap'),
});

/** Captions read from a file and checked, waiting to be saved with the video. */
export interface CaptionsDraft {
  fileName: string;
  cues: CaptionCue[];
}

/**
 * Picking a subtitle file: SRT or VTT is read in the browser, checked by the
 * same rules the server and the Website console's editor apply, and held until
 * the video is saved. A file that cannot be used says why in `error`.
 */
export function useCaptionsFile() {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<CaptionsDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (file: File) => {
      setError(null);
      let source: string;
      try {
        source = await file.text();
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'captionsRead', { message: messageOf(cause) });
        setError(t('learning.uploads.captionsUnreadable'));
        return;
      }
      const cues = parseVtt(source);
      if (cues.length === 0) {
        setError(t('learning.uploads.captionsEmpty'));
        return;
      }
      const verdict = makeCaptionCuesSchema(captionMessages(t)).safeParse(cues);
      if (!verdict.success) {
        setError(t('learning.uploads.captionsInvalid', { vars: { problem: verdict.error.issues[0].message } }));
        return;
      }
      setDraft({ fileName: file.name, cues });
    },
    [t],
  );

  const clear = useCallback(() => {
    setDraft(null);
    setError(null);
  }, []);

  return { draft, error, load, clear };
}
