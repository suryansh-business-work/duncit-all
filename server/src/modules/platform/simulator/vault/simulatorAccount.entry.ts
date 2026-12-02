import { getUrlConfigs } from '@config/url-configs';
import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import type { SimulatorEnvironment } from '../simulator.constants';
import { badInput } from '../simulator.errors';
import { ALL_APPLICATIONS } from './simulatorAccount.place';

/**
 * How an account that is not saved yet gets into the vault without its password
 * passing through an AI. The AI asks for this link and hands it to the person;
 * the person opens the Tech portal, signed in as themselves, and types the
 * details into the Add account form, which the link opens with the application
 * and environment already chosen. The portal's own checks and permissions apply.
 */

/** The vault page of the Tech portal (portals/tech/src/pages/app-web-simulator/shared/paths.ts). */
const VAULT_PATH = '/app-web-simulator/vault';

export interface CredentialEntry {
  url: string;
  application_key: string;
  environment: SimulatorEnvironment;
  steps: string[];
}

export async function credentialEntryOf(applicationKey: string, environment: SimulatorEnvironment): Promise<CredentialEntry> {
  const typed = applicationKey.trim();
  const application_key = typed.toUpperCase() === ALL_APPLICATIONS ? ALL_APPLICATIONS : typed.toLowerCase();
  const where = application_key === ALL_APPLICATIONS ? { environment } : { key: application_key, environment };
  if (!(await SimulatorApplicationModel.exists(where))) throw badInput('Pick an application registered in this environment.', 'application_key');
  const { techUrl } = await getUrlConfigs();
  const url = new URL(VAULT_PATH, techUrl);
  url.search = new URLSearchParams({ add: '1', application: application_key, environment }).toString();
  return {
    url: url.toString(),
    application_key,
    environment,
    steps: [
      'Open the link while signed in to the Tech portal as yourself.',
      'Give the account a label, check the application and the sign-in method, and type its email or phone number and its password.',
      'Save, then tell the assistant the account is saved. It signs in by the account id and never sees the password.',
    ],
  };
}
