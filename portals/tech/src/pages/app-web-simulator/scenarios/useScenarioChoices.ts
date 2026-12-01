import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { SimulatorEnvironment } from '@duncit/gql-types';
import { useSimulatorAccess } from '../shared/access';
import { SCENARIO_ACCOUNTS, SCENARIO_CHOICES } from './queries';

/**
 * What a scenario may name: the devices, the applications of one environment
 * and the accounts of one application. Accounts are asked for only by somebody
 * who may see them; for anybody else the list is empty.
 */
export function useScenarioChoices(environment: SimulatorEnvironment, applicationKey: string) {
  const { can } = useSimulatorAccess();
  const choices = useQuery(SCENARIO_CHOICES);
  const accounts = useQuery(SCENARIO_ACCOUNTS, {
    variables: { application_key: applicationKey, environment },
    skip: applicationKey === '' || !can('simulator.credentials.view_metadata'),
  });
  const { data } = choices;
  const deviceOptions = useMemo(() => (data?.simulatorDevices ?? []).map(({ id, name }) => ({ value: id, label: name })), [data]);
  const applicationOptions = useMemo(
    () =>
      (data?.simulatorApplications ?? [])
        .filter((application) => application.environment === environment)
        .map(({ key, name }) => ({ value: key, label: name })),
    [data, environment],
  );
  const accountRows = accounts.data?.simulatorAccounts;
  const accountOptions = useMemo(
    () => (accountRows ?? []).map(({ id, label, role_label }) => ({ value: id, label: role_label ? `${label} (${role_label})` : label })),
    [accountRows],
  );
  return {
    loading: choices.loading && !data,
    error: choices.error ?? accounts.error,
    devices: deviceOptions,
    applications: applicationOptions,
    accounts: accountOptions,
  };
}
