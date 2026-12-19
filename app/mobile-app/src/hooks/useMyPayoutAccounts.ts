import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { MyPayoutAccountsDocument } from '@/graphql/wallet';
import { graphqlRequest } from '@/services/graphql.client';

export type PayoutAccount = ResultOf<typeof MyPayoutAccountsDocument>['myPayoutAccounts'][number];

interface State {
  accounts: PayoutAccount[];
  loading: boolean;
  error: string | null;
}

/**
 * The signed-in person's ₹1-verified payout accounts, loaded each time `open`
 * turns true (an account verified meanwhile shows up the next time).
 */
export function useMyPayoutAccounts(open: boolean, fallbackError: string): State {
  const [state, setState] = useState<State>({ accounts: [], loading: false, error: null });

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    graphqlRequest(MyPayoutAccountsDocument, {}, { auth: true })
      .then(
        (res) =>
          active && setState({ accounts: res.myPayoutAccounts, loading: false, error: null }),
      )
      .catch(
        (error: unknown) =>
          active &&
          setState({
            accounts: [],
            loading: false,
            error: error instanceof Error ? error.message : fallbackError,
          }),
      );
    return () => {
      active = false;
    };
  }, [open, fallbackError]);

  return state;
}
