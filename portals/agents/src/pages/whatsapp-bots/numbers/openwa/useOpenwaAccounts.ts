import { useCallback, useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError, waGroupsEngineReady } from '@duncit/utils';
import { AGENTS_WA_ACCOUNTS, AGENTS_WA_ADD_ACCOUNT, AGENTS_WA_CANCEL_LINKING, AGENTS_WA_CONNECT, AGENTS_WA_DISCONNECT, AGENTS_WA_ENGINES } from '../../queries';

/** The id a change runs for: an account's, or one of these for the page-wide ones. */
export const ADDING = 'new';
export const REFRESHING = 'refresh';

/**
 * OpenWA's numbers are the WhatsApp accounts linked in the CRM: link one more, start or stop one, give up
 * linking one, and ask the gateway about every one again. Logging out stays in the CRM. One change at a
 * time (`busy` names it); each reads the numbers again (`onChanged`) and says why it failed.
 */
export function useOpenwaAccounts(onChanged: () => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const engines = useQuery(AGENTS_WA_ENGINES);
  const [addAccount] = useMutation(AGENTS_WA_ADD_ACCOUNT);
  const [connect] = useMutation(AGENTS_WA_CONNECT);
  const [disconnectAccount] = useMutation(AGENTS_WA_DISCONNECT);
  const [cancel] = useMutation(AGENTS_WA_CANCEL_LINKING);
  const [busy, setBusy] = useState<string | null>(null);

  /** Run one change; true when it worked. */
  const run = useCallback(
    async (id: string, failedKey: string, change: () => Promise<unknown>): Promise<boolean> => {
      setBusy(id);
      let worked = false;
      try {
        await change();
        onChanged();
        worked = true;
      } catch (error) {
        notifyError(parseApiError(error, t(failedKey)));
      } finally {
        setBusy(null);
      }
      return worked;
    },
    [onChanged, t],
  );

  /** A new account to link — `engine` links it on that engine (the server's default when left out). Its id, or null. */
  const add = useCallback(
    async (engine?: string): Promise<string | null> => {
      let id: string | null = null;
      await run(ADDING, 'agents.whatsappBots.openwa.addFailed', async () => {
        const answer = await addAccount({ variables: { engine: engine ?? null } });
        id = answer.data?.waAddAccount.id ?? null;
      });
      return id;
    },
    [run, addAccount],
  );

  /** Start an account's session; `restart` stops a stuck engine first. */
  const start = useCallback(
    (id: string, restart: boolean) => run(id, 'agents.whatsappBots.openwa.connectFailed', () => connect({ variables: { account_id: id, restart } })),
    [run, connect],
  );

  const disconnect = useCallback(
    async (id: string): Promise<boolean> => {
      const ok = await run(id, 'agents.whatsappBots.openwa.disconnectFailed', () => disconnectAccount({ variables: { account_id: id } }));
      if (ok) notifySuccess(t('agents.whatsappBots.openwa.disconnected'));
      return ok;
    },
    [run, disconnectAccount, t],
  );

  const cancelLinking = useCallback(
    (id: string) => run(id, 'agents.whatsappBots.openwa.cancelFailed', () => cancel({ variables: { account_id: id } })),
    [run, cancel],
  );

  /** Ask the gateway about every account, then read the numbers again. */
  const refreshAll = useCallback(
    () => run(REFRESHING, 'agents.whatsappBots.openwa.refreshFailed', () => client.query({ query: AGENTS_WA_ACCOUNTS, variables: { refresh: true }, fetchPolicy: 'network-only' })),
    [run, client],
  );

  return { busy, groupsReady: waGroupsEngineReady(engines.data?.waEngines), add, start, disconnect, cancelLinking, refreshAll };
}
