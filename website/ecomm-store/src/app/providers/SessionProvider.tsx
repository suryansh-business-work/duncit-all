import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';

import { STORE_ME, type StoreMe } from '../../graphql/account';
import { MERGE_GUEST } from '../../graphql/cart';
import { getCartToken } from '../../lib/cartToken';
import { useBrowserState } from '../../lib/hydration';
import { storeLog } from '../../lib/log';
import { STORAGE_KEYS, readStored, removeStored, writeStored } from '../../lib/storage';

interface SessionValue {
  signedIn: boolean;
  me: StoreMe | null;
  /** True while a stored token is being checked against `me`. */
  resolving: boolean;
  /** Store a fresh session token, fold the guest cart in, then reload data. */
  completeSignIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  dialogOpen: boolean;
  openSignIn: () => void;
  /** Opens sign-in and, once it has worked, does what the shopper came for. Closing the dialog drops it. */
  signInThen: (action: () => void) => void;
  closeSignIn: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const client = useApolloClient();
  // Signed out on the server's page; the stored session is picked up right after hydration.
  const [token, setToken] = useBrowserState<string | null>(() => readStored(STORAGE_KEYS.token), null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const afterSignIn = useRef<(() => void) | null>(null);
  const { data, loading } = useQuery(STORE_ME, {
    skip: !token,
    fetchPolicy: 'cache-and-network',
  });
  const me = token ? (data?.me ?? null) : null;

  // A stored token the server no longer recognises answers `me: null`, so drop it.
  useEffect(() => {
    if (token && !loading && data?.me === null) {
      removeStored(STORAGE_KEYS.token);
      setToken(null);
    }
  }, [token, loading, data, setToken]);

  const completeSignIn = useCallback(
    async (next: string) => {
      writeStored(STORAGE_KEYS.token, next);
      setToken(next);
      setDialogOpen(false);
      try {
        await client.mutate({ mutation: MERGE_GUEST, variables: { cart_token: getCartToken() } });
      } catch (error) {
        storeLog.warn('session', 'mergeGuest', { error });
      }
      await client.resetStore();
      const action = afterSignIn.current;
      afterSignIn.current = null;
      action?.();
    },
    [client, setToken],
  );

  const signOut = useCallback(async () => {
    removeStored(STORAGE_KEYS.token);
    setToken(null);
    await client.resetStore();
  }, [client, setToken]);

  const openSignIn = useCallback(() => setDialogOpen(true), []);
  const signInThen = useCallback((action: () => void) => {
    afterSignIn.current = action;
    setDialogOpen(true);
  }, []);
  const closeSignIn = useCallback(() => {
    afterSignIn.current = null;
    setDialogOpen(false);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      signedIn: Boolean(token),
      me,
      resolving: Boolean(token) && loading && !me,
      completeSignIn,
      signOut,
      dialogOpen,
      openSignIn,
      signInThen,
      closeSignIn,
    }),
    [token, me, loading, completeSignIn, signOut, dialogOpen, openSignIn, signInThen, closeSignIn],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useStoreSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useStoreSession needs a SessionProvider');
  return value;
}
