import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { DEFAULT_CHAT_THEME, type ChatTheme } from '@duncit/theme';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { CHAT_THEME, SAVE_CHAT_THEME } from './queries';

/** The signed-in person's chat theme, kept on the server: the same in every chat, console and device. A pick shows at once, and steps back when it could not be saved. */
export function useChatTheme() {
  const { t } = useTranslation();
  const { data } = useQuery<{ chatTheme: ChatTheme }>(CHAT_THEME);
  const [save] = useMutation<{ saveChatTheme: ChatTheme }>(SAVE_CHAT_THEME);
  const [picked, setPicked] = useState<ChatTheme | null>(null);

  const pick = async (next: ChatTheme): Promise<void> => {
    const before = picked;
    setPicked(next);
    try {
      await save({ variables: { theme: next }, refetchQueries: ['ChatTheme'] });
      notify(t('shell.chatTheme.saved'), 'success');
    } catch (err) {
      setPicked(before);
      notify(parseApiError(err), 'error');
    }
  };
  return { theme: picked ?? data?.chatTheme ?? DEFAULT_CHAT_THEME, pick };
}
