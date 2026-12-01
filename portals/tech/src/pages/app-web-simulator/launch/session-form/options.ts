import type { SimulatorEnvironment } from '@duncit/gql-types';
import type { RhfSelectOption } from '@duncit/forms';
import type { Translate } from '@duncit/table';
import { pixels } from '../../shared/format';
import { BROWSER_KEY, ENVIRONMENT_KEY, NETWORK_KEY, optionsOf } from '../../shared/labels';
import { accountName } from '../accounts';
import type { LaunchAccount, LaunchApplication, LaunchDevice } from '../queries';
import { SESSION_MODE_KEY } from '../sessions/labels';
import { FROM_DEVICE, GUEST } from './session.types';

/** An environment with nothing to open in it is shown, and cannot be picked. Staging always can. */
export const environmentOptions = (applications: readonly LaunchApplication[], t: Translate): RhfSelectOption[] =>
  optionsOf(ENVIRONMENT_KEY, t).map((option) => ({
    ...option,
    disabled: option.value !== 'STAGING' && !applications.some((application) => application.environment === option.value),
  }));

export const applicationOptions = (applications: readonly LaunchApplication[], environment: SimulatorEnvironment): RhfSelectOption[] =>
  applications.filter((application) => application.environment === environment).map(({ id, name }) => ({ value: id, label: name }));

/** The devices an application is opened on: every one, unless it names kinds. */
export function devicesFor(devices: readonly LaunchDevice[], application: LaunchApplication | undefined): LaunchDevice[] {
  const kinds = application?.device_categories ?? [];
  return devices.filter((device) => kinds.length === 0 || kinds.includes(device.category));
}

export const deviceOptions = (devices: readonly LaunchDevice[]): RhfSelectOption[] =>
  devices.map(({ id, name, width, height }) => ({ value: id, label: `${name} (${pixels(width, height)})` }));

export const browserOptions = (t: Translate): RhfSelectOption[] => [{ value: FROM_DEVICE, label: t('simulator.launch.fromDevice') }, ...optionsOf(BROWSER_KEY, t)];

export const networkOptions = (t: Translate): RhfSelectOption[] => [{ value: FROM_DEVICE, label: t('simulator.launch.fromDevice') }, ...optionsOf(NETWORK_KEY, t)];

/** AI is offered only where the person may run automation and the application lets AI operate it. */
export const modeOptions = (aiAllowed: boolean, t: Translate): RhfSelectOption[] =>
  optionsOf(SESSION_MODE_KEY, t).map((option) => ({ ...option, disabled: option.value !== 'MANUAL' && !aiAllowed }));

export const orientationOptions = (t: Translate): RhfSelectOption[] => [
  { value: 'PORTRAIT', label: t('simulator.launch.portrait') },
  { value: 'LANDSCAPE', label: t('simulator.launch.landscape') },
];

/** The saved accounts, and Guest only where the application can be used without signing in. */
export function accountOptions(application: LaunchApplication | undefined, accounts: readonly LaunchAccount[], t: Translate): RhfSelectOption[] {
  const guest = application?.auth_types.includes('GUEST') ? [{ value: GUEST, label: t('simulator.session.guest') }] : [];
  return [...guest, ...accounts.map((account) => ({ value: account.id, label: accountName(account) }))];
}
