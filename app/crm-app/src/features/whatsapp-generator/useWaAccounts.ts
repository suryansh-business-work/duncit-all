import { useCallback, useEffect, useRef } from 'react';
import { WA_POLL_MS, waAccountsToStart, waShouldRetryError } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import type { WaAccount } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import {
  CrmAppWhatsappAccountsDocument,
  CrmAppWhatsappAddAccountDocument,
  CrmAppWhatsappCancelLinkingDocument,
  CrmAppWhatsappConnectDocument,
  CrmAppWhatsappDisconnectDocument,
  CrmAppWhatsappLogoutDocument,
} from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

const SCOPE = 'crm-app/WhatsAppAccounts';
const REFRESHED = { refresh: true };
const NONE: readonly WaAccount[] = [];

/**
 * Every account, the gateway asked about each first; read again WA_POLL_MS after the last answer
 * while one is connecting, so a slow gateway is never asked twice at once.
 */
function useLiveAccounts() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppWhatsappAccountsDocument, REFRESHED, {
    fallbackError: t('crmWaGen.accounts.loadFailed'),
  });
  const { data, error, refetch } = query;
  const connecting = data?.waAccounts.some((account) => account.status === 'CONNECTING') ?? false;
  useEffect(() => {
    if (!connecting) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      timer = setTimeout(() => fireAndForget(poll(), logs.crmApp, SCOPE, 'poll'), WA_POLL_MS);
    };
    const poll = async () => {
      await refetch();
      if (!stopped) schedule();
    };
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [connecting, refetch]);
  useEffect(() => {
    if (error) logs.crmApp.warn(SCOPE, 'read', { error });
  }, [error]);
  return query;
}

/**
 * The linked WhatsApp accounts and what can be done with them — the portal's useWaAccounts:
 * - the first list read starts what dropped on its own, and the first account when nothing is
 *   connected, so its QR shows without a press (waAccountsToStart);
 * - while any account is connecting, the list is read again every WA_POLL_MS;
 * - a start that fails is retried a couple of times, for accounts somebody started on this visit.
 */
export function useWaAccounts() {
  const { data, loading, error, refetch } = useLiveAccounts();
  const { run, busy, error: actionError } = useWaAction('WhatsAppAccounts');
  const accounts = data?.waAccounts ?? NONE;

  /** Make one change, then read the list again, also when it was refused. True when it worked. */
  const change = useCallback(
    (action: string, work: () => Promise<unknown>) =>
      run(action, async () => {
        try {
          await work();
        } finally {
          await refetch();
        }
      }),
    [run, refetch],
  );

  // Accounts whose failed starts may be retried, how often they were, and starts on their way.
  const armed = useRef(new Set<string>());
  const retries = useRef(new Map<string, number>());
  const inFlight = useRef(new Set<string>());

  const start = useCallback(
    async (id: string, restart: boolean): Promise<void> => {
      if (inFlight.current.has(id)) return;
      inFlight.current.add(id);
      armed.current.add(id);
      await change('connect', async () => {
        try {
          await gqlRequest(CrmAppWhatsappConnectDocument, { restart, account_id: id });
        } finally {
          // Before the list is read again, so what that read says can already be retried.
          inFlight.current.delete(id);
        }
      });
    },
    [change],
  );

  const firstSeen = useRef(false);
  useEffect(() => {
    if (!data) return;
    if (!firstSeen.current) {
      firstSeen.current = true;
      for (const account of data.waAccounts)
        if (account.status === 'CONNECTING') armed.current.add(account.id);
      for (const { id, restart } of waAccountsToStart(data.waAccounts))
        fireAndForget(start(id, restart), logs.crmApp, SCOPE, 'autoStart');
      return;
    }
    for (const { id, status } of data.waAccounts) {
      const tried = retries.current.get(id) ?? 0;
      const retry = waShouldRetryError(status, armed.current.has(id), tried);
      if (!retry || inFlight.current.has(id)) continue;
      retries.current.set(id, tried + 1);
      fireAndForget(start(id, true), logs.crmApp, SCOPE, 'errorRestart');
    }
  }, [data, start]);

  /** A new account to link; `engine` links it on that engine (the server's default when left out). */
  const add = useCallback(
    (engine?: string) =>
      change('add', async () => {
        const { waAddAccount } = await gqlRequest(
          CrmAppWhatsappAddAccountDocument,
          engine ? { engine } : {},
        );
        armed.current.add(waAddAccount.id);
      }),
    [change],
  );
  const disconnect = useCallback(
    (id: string) => {
      armed.current.delete(id);
      return change('disconnect', () =>
        gqlRequest(CrmAppWhatsappDisconnectDocument, { account_id: id }),
      );
    },
    [change],
  );
  /** Log an account out; with `addNext`, or when nothing else is connected, the next QR opens at once. */
  const logout = useCallback(
    async (id: string, addNext: boolean): Promise<boolean> => {
      armed.current.delete(id);
      const left = accounts.some((account) => account.id !== id && account.status === 'CONNECTED');
      const done = await change('logout', () =>
        gqlRequest(CrmAppWhatsappLogoutDocument, { account_id: id }),
      );
      if (done && (addNext || !left)) await add();
      return done;
    },
    [accounts, change, add],
  );
  const cancelLinking = useCallback(
    (id: string) => {
      armed.current.delete(id);
      return change('cancelLinking', () =>
        gqlRequest(CrmAppWhatsappCancelLinkingDocument, { account_id: id }),
      );
    },
    [change],
  );

  return {
    accounts,
    /** The list was read at least once; a later read that fails keeps what is shown. */
    loaded: data !== null,
    loading,
    error,
    busy,
    actionError,
    start,
    add,
    disconnect,
    logout,
    cancelLinking,
    refetch,
  };
}

export type WaAccountsState = ReturnType<typeof useWaAccounts>;
