import { useCallback, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { AGENTS_FLOW_NUMBERS, AGENTS_SET_BOT_NUMBERS } from '../queries';

/** The bot's numbers with this one switched on (added once) or off. */
export const withNumber = (numbers: readonly string[], key: string, on: boolean): string[] =>
  on ? [...numbers.filter((value) => value !== key), key] : numbers.filter((value) => value !== key);

/**
 * Switch one bot on or off for one number. The bot's numbers are read fresh first, so a number it is
 * switched on for that this page does not list (an unlinked account) is never dropped by the change.
 */
export function useToggleBotNumber(onChanged: () => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [setNumbers] = useMutation(AGENTS_SET_BOT_NUMBERS);
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = useCallback(
    async (flowId: string, numberKey: string, on: boolean) => {
      setBusy(flowId);
      try {
        const { data } = await client.query({ query: AGENTS_FLOW_NUMBERS, variables: { id: flowId }, fetchPolicy: 'network-only' });
        const flow = data?.automationFlow;
        if (!flow) {
          notifyError(t('agents.whatsappBots.botsDialog.botMissing'));
          return;
        }
        const numbers = withNumber(flow.numbers, numberKey, on);
        const result = await setNumbers({ variables: { flow_id: flowId, numbers } });
        const paused = !on && numbers.length === 0 && result.data?.setWhatsappBotNumbers.status === 'PAUSED';
        if (paused) notifySuccess(t('agents.whatsappBots.botsDialog.pausedNoNumber'));
        else notifySuccess(on ? t('agents.whatsappBots.botsDialog.switchedOn') : t('agents.whatsappBots.botsDialog.switchedOff'));
        onChanged();
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.botsDialog.toggleFailed')));
      } finally {
        setBusy(null);
      }
    },
    [client, setNumbers, onChanged, t],
  );

  return { toggle, busy };
}
