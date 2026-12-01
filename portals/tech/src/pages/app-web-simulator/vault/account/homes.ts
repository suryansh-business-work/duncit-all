import type { Translate } from '@duncit/table';
import { ALL_APPLICATIONS, applicationLabel } from '../labels';
import type { VaultApplication } from '../queries';

/**
 * Where a new account can belong: every application of one environment, for a
 * sign-in they all share, or one application. A shared one never crosses environments.
 */
export function homesOf(applications: readonly VaultApplication[], t: Translate): VaultApplication[] {
  const environments = [...new Set(applications.map(({ environment }) => environment))];
  const shared = environments.map((environment) => ({
    id: `${ALL_APPLICATIONS}:${environment}`,
    key: ALL_APPLICATIONS,
    name: applicationLabel(ALL_APPLICATIONS, t),
    environment,
    auth_types: [...new Set(applications.filter((application) => application.environment === environment).flatMap(({ auth_types }) => auth_types))],
  }));
  return [...shared, ...applications];
}
