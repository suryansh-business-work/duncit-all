import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { parseApiError } from '@duncit/utils';
import type { PauseChatFormValues } from '../../../forms/pause-chat';
import { AGENTS_PAUSE_CHAT, AGENTS_RELEASE_CHAT, type SessionRow } from '../queries';

/** One chat: the bot number and the person's phone. */
export type ChatRef = Pick<SessionRow, 'account_key' | 'contact_phone'>;

/**
 * Keep every bot quiet with one person at one number for some hours, or hand the chat back to the bots
 * now. The chat is the session's number (`account_key`) and the person's phone.
 */
export function useChatControl(provider: WhatsappBotProvider) {
  const { t } = useTranslation();
  const [pauseMutation, { loading: pausing }] = useMutation(AGENTS_PAUSE_CHAT);
  const [releaseMutation] = useMutation(AGENTS_RELEASE_CHAT);

  const pause = useCallback(
    async (row: ChatRef, values: PauseChatFormValues): Promise<boolean> => {
      try {
        const result = await pauseMutation({
          variables: { provider, account_key: row.account_key, contact: row.contact_phone, hours: Number(values.hours), reason: values.reason || null },
        });
        const until = result.data?.pauseWhatsappBotChat;
        notifySuccess(until ? t('agents.whatsappBots.sessions.pausedUntil', { vars: { until: formatDateTime(until) } }) : t('agents.whatsappBots.sessions.paused'));
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.sessions.pauseFailed')));
        return false;
      }
    },
    [pauseMutation, provider, t],
  );

  const release = useCallback(
    async (row: ChatRef): Promise<void> => {
      try {
        await releaseMutation({ variables: { provider, account_key: row.account_key, contact: row.contact_phone } });
        notifySuccess(t('agents.whatsappBots.sessions.released'));
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.sessions.releaseFailed')));
      }
    },
    [releaseMutation, provider, t],
  );

  return { pause, pausing, release };
}
