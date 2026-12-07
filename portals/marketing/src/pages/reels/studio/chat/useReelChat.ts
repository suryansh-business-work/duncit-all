import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { useTranslation, type ChatModelChoice } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { SEND_REEL_MESSAGE } from '../../queries';

/** A request on its way to the editor: shown in the transcript before the server has it. */
export interface PendingTurn {
  text: string;
  imageUrls: string[];
}

/** The file's own name out of its address — what the editor is told the picture is called. */
function fileNameOf(url: string): string {
  try {
    const path = new URL(url).pathname;
    return decodeURIComponent(path.slice(path.lastIndexOf('/') + 1)) || 'image';
  } catch {
    return 'image';
  }
}

/**
 * One chat turn with the editor.
 *
 * A turn takes as long as the model does — a few seconds — so the request is
 * drawn at once and the reply's place is held by a "working" line. The server
 * answers with the whole reel, which Apollo writes over the cached one: the
 * real transcript replaces both, and the new edit reaches the player, with no
 * second read of the reel in between.
 */
export function useReelChat(projectId: string) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingTurn | null>(null);
  const [sendMutation] = useMutation(SEND_REEL_MESSAGE);

  /** Answers true when the turn went through, so the composer knows to clear. */
  const send = useCallback(
    async (text: string, imageUrls: string[], choice?: ChatModelChoice): Promise<boolean> => {
      setPending({ text, imageUrls });
      let sent = true;
      try {
        const uploads = imageUrls.map((url) => ({ url, name: fileNameOf(url) }));
        const pick = choice?.model ? { model: choice.model, effort: choice.effort || null } : {};
        await sendMutation({ variables: { input: { project_id: projectId, text, uploads, ...pick } } });
      } catch (error) {
        notifyError(parseApiError(error, t('ai.reels.chat.sendFailed')));
        sent = false;
      }
      setPending(null);
      return sent;
    },
    [sendMutation, projectId, t]
  );

  return { send, pending, sending: pending !== null };
}
