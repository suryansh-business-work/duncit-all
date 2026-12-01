import { useQuery } from '@apollo/client/react';
import type { SimulatorEnvironment, SimulatorSessionMode } from '@duncit/gql-types';
import { useSimulatorAccess } from '../shared/access';
import { SIMULATOR_LAUNCH_ACCOUNTS, type LaunchAccount } from './queries';

const NO_ACCOUNTS: LaunchAccount[] = [];

/** Whether an account may be used now, for a session of this kind. The server checks it again. */
export function isUsable(account: LaunchAccount, mode: SimulatorSessionMode): boolean {
  const operation = mode === 'MANUAL' ? 'MANUAL' : 'AUTOMATION';
  return account.status === 'ACTIVE' && !account.expired && account.allowed_operations.includes(operation);
}

/** What an account is called in a list: its label, what it is for, and a hint of who it is. */
export const accountName = (account: LaunchAccount): string => [account.label, account.role_label, account.identifier_hint].filter(Boolean).join(' · ');

interface Target {
  application_key: string;
  environment: SimulatorEnvironment;
  mode: SimulatorSessionMode;
}

/** The saved accounts this person may sign in with; none while no application is chosen. */
export function useLaunchAccounts({ application_key, environment, mode }: Target) {
  const { can } = useSimulatorAccess();
  const allowed = can('simulator.credentials.view_metadata') && can('simulator.credentials.use');
  const { data, error, loading } = useQuery(SIMULATOR_LAUNCH_ACCOUNTS, {
    variables: { application_key, environment },
    skip: !allowed || application_key === '',
    fetchPolicy: 'cache-and-network',
  });
  const accounts = data?.simulatorAccounts ?? NO_ACCOUNTS;
  return { allowed, error, loading, accounts: accounts.filter((account) => isUsable(account, mode)) };
}
