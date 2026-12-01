import { useQuery } from '@apollo/client/react';
import { WA_ACCOUNTS, type WaAccount, type WaAccountsData } from './waAccounts.gql';

const NONE: WaAccount[] = [];

/** The linked accounts as last known, for a picker or a label; the gateway is not asked. */
export function useWaAccountList(): WaAccount[] {
  const { data } = useQuery<WaAccountsData>(WA_ACCOUNTS, { variables: { refresh: false }, fetchPolicy: 'cache-and-network' });
  return data?.waAccounts ?? NONE;
}
