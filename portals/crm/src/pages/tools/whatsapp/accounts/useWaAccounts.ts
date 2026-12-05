import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { MutationWaAddAccountArgs, MutationWaConnectArgs, MutationWaDisconnectArgs, MutationWaLogoutArgs, MutationWaCancelLinkingArgs } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError, WA_POLL_MS, waAccountsToStart, waShouldRetryError } from '@duncit/utils';
import {
  WA_ACCOUNTS,
  WA_ADD_ACCOUNT,
  WA_CANCEL_LINKING,
  WA_CONNECT,
  WA_DISCONNECT,
  WA_LOGOUT,
  type WaAccount,
  type WaAccountsData,
} from '../../../../components/wa-shared/waAccounts.gql';

const LOGGER = logs.portal.crm;
const SCOPE = 'WhatsAppAccounts';
const NONE: WaAccount[] = [];

/**
 * The linked WhatsApp accounts and what can be done with them.
 * - The first list read starts what dropped on its own, and the first account when nothing is
 *   connected, so its QR shows without a press (waAccountsToStart, shared with the CRM app).
 * - While any account is connecting, the list is read again every WA_POLL_MS.
 * - A start that fails is retried a couple of times, for accounts somebody started on this visit.
 */
export function useWaAccounts() {
  const { data, loading, error: loadError, refetch, startPolling, stopPolling } = useQuery<WaAccountsData>(WA_ACCOUNTS, {
    variables: { refresh: true },
    fetchPolicy: 'network-only',
  });
  const [connect] = useMutation<{ waConnect: WaAccount }, MutationWaConnectArgs>(WA_CONNECT);
  const [addAccount] = useMutation<{ waAddAccount: WaAccount }, MutationWaAddAccountArgs>(WA_ADD_ACCOUNT);
  const [disconnectAccount] = useMutation<{ waDisconnect: WaAccount }, MutationWaDisconnectArgs>(WA_DISCONNECT);
  const [logoutAccount] = useMutation<{ waLogout: WaAccount }, MutationWaLogoutArgs>(WA_LOGOUT);
  const [cancel] = useMutation<{ waCancelLinking: boolean }, MutationWaCancelLinkingArgs>(WA_CANCEL_LINKING);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Counts the changes made: a list that reads the same after one is the same object, yet may need a retry.
  const [changes, setChanges] = useState(0);
  const accounts = data?.waAccounts ?? NONE;
  const connecting = accounts.some((account) => account.status === 'CONNECTING');

  useEffect(() => {
    if (connecting) startPolling(WA_POLL_MS);
    else stopPolling();
  }, [connecting, startPolling, stopPolling]);

  /** Run one change, then read the list again. True when it worked. */
  const run = useCallback(
    async (id: string, operation: string, change: () => Promise<unknown>): Promise<boolean> => {
      setBusy(id);
      setActionError(null);
      let ok = true;
      try {
        await change();
      } catch (error) {
        ok = false;
        LOGGER.warn(SCOPE, operation, { error });
        setActionError(parseApiError(error));
      }
      await refetch().catch((error: unknown) => LOGGER.warn(SCOPE, 'refetch', { error }));
      setBusy(null);
      setChanges((made) => made + 1);
      return ok;
    },
    [refetch],
  );

  // Accounts whose failed starts may be retried, how often they were, and starts on their way.
  const armed = useRef(new Set<string>());
  const retries = useRef(new Map<string, number>());
  const inFlight = useRef(new Set<string>());

  const start = useCallback(
    async (id: string, restart: boolean): Promise<void> => {
      inFlight.current.add(id);
      armed.current.add(id);
      // Off its way before the list is read again, so a start that failed at once is retried from that list.
      await run(id, 'connect', () => connect({ variables: { restart, account_id: id } }).finally(() => inFlight.current.delete(id)));
    },
    [run, connect],
  );

  const firstSeen = useRef(false);
  useEffect(() => {
    if (!data) return;
    if (!firstSeen.current) {
      firstSeen.current = true;
      for (const account of data.waAccounts) if (account.status === 'CONNECTING') armed.current.add(account.id);
      for (const { id, restart } of waAccountsToStart(data.waAccounts)) fireAndForget(start(id, restart), LOGGER, SCOPE, 'autoStart');
      return;
    }
    for (const account of data.waAccounts) {
      const tried = retries.current.get(account.id) ?? 0;
      if (!waShouldRetryError(account.status, armed.current.has(account.id), tried) || inFlight.current.has(account.id)) continue;
      retries.current.set(account.id, tried + 1);
      fireAndForget(start(account.id, true), LOGGER, SCOPE, 'errorRestart');
    }
  }, [data, changes, start]);

  /** A new account to link; `engine` links it on that engine (the server's default when left out). */
  const add = useCallback(
    (engine?: string) =>
      run('new', 'add', async () => {
        const answer = await addAccount({ variables: { engine } });
        if (answer.data) armed.current.add(answer.data.waAddAccount.id);
      }),
    [run, addAccount],
  );
  const disconnect = useCallback(
    (id: string) => {
      armed.current.delete(id);
      return run(id, 'disconnect', () => disconnectAccount({ variables: { account_id: id } }));
    },
    [run, disconnectAccount],
  );
  /** Log an account out; with `addNext`, or when nothing else is connected, the next QR opens at once. */
  const logout = useCallback(
    async (id: string, addNext: boolean): Promise<boolean> => {
      armed.current.delete(id);
      const left = accounts.some((account) => account.id !== id && account.status === 'CONNECTED');
      const ok = await run(id, 'logout', () => logoutAccount({ variables: { account_id: id } }));
      if (ok && (addNext || !left)) await add();
      return ok;
    },
    [accounts, run, logoutAccount, add],
  );
  const cancelLinking = useCallback(
    (id: string) => {
      armed.current.delete(id);
      return run(id, 'cancelLinking', () => cancel({ variables: { account_id: id } }));
    },
    [run, cancel],
  );

  return useMemo(
    () => ({ accounts, loading: loading && !data, error: data ? undefined : loadError, busy, actionError, start, add, disconnect, logout, cancelLinking, refetch }),
    [accounts, loading, data, loadError, busy, actionError, start, add, disconnect, logout, cancelLinking, refetch],
  );
}

export type WaAccountsState = ReturnType<typeof useWaAccounts>;
