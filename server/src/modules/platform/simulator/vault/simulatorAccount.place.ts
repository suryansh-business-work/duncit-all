import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import type { ISimulatorAccount } from './simulatorAccount.model';

/**
 * Which applications an account signs in to: its one, or every application of
 * its environment. Never another environment's: staging details stay on staging.
 * A registered key is always lowercase, so this one can never be an application's.
 */
export const ALL_APPLICATIONS = 'ALL';

export interface AccountPlace {
  application_key: string;
  environment: string;
}

/** The accounts of one application, as a query; a shared one only where the application signs in its way. */
export async function accountsFor({ application_key, environment }: AccountPlace): Promise<Record<string, unknown>> {
  const application = await SimulatorApplicationModel.findOne({ key: application_key, environment }).select('auth_types').lean();
  return {
    environment,
    $or: [{ application_key }, { application_key: ALL_APPLICATIONS, auth_type: { $in: application?.auth_types ?? [] } }],
  };
}

/** Whether an account may sign in there: the same rule, for one account. */
export async function accountFits(account: Pick<ISimulatorAccount, 'application_key' | 'environment' | 'auth_type'>, place: AccountPlace): Promise<boolean> {
  if (account.environment !== place.environment) return false;
  if (account.application_key === place.application_key) return true;
  if (account.application_key !== ALL_APPLICATIONS) return false;
  return (await SimulatorApplicationModel.exists({ key: place.application_key, environment: place.environment, auth_types: account.auth_type })) !== null;
}
