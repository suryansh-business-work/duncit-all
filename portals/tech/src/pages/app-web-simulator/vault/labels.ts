import type { StatusColorMap } from '@duncit/ui';
import type { Translate } from '@duncit/table';
import type { KeyMap } from '../shared/labels';

/** The vault's own words for what the server sends. */

/** The application key of an account every application of its environment shares. */
export const ALL_APPLICATIONS = 'ALL';

export const applicationLabel = (key: string, t: Translate): string => (key === ALL_APPLICATIONS ? t('simulatorAdmin.vault.allApplications') : key);

export const AUTH_TYPE_KEY: KeyMap = {
  GUEST: 'simulatorAdmin.vault.auth.guest',
  EMAIL_PASSWORD: 'simulatorAdmin.vault.auth.email',
  PHONE_PASSWORD: 'simulatorAdmin.vault.auth.phone',
  HUMAN_ASSISTED: 'simulatorAdmin.vault.auth.human',
};

export const OPERATION_KEY: KeyMap = {
  MANUAL: 'simulatorAdmin.vault.operation.manual',
  AUTOMATION: 'simulatorAdmin.vault.operation.automation',
  RECORDING: 'simulatorAdmin.vault.operation.recording',
};

export const ACCOUNT_STATUS_KEY: KeyMap = {
  ACTIVE: 'simulatorAdmin.vault.state.active',
  REVOKED: 'simulatorAdmin.vault.state.revoked',
  EXPIRED: 'simulatorAdmin.vault.state.expired',
};

export const ACCOUNT_STATUS_COLOR: StatusColorMap = { ACTIVE: 'success', REVOKED: 'error', EXPIRED: 'warning' };

export const ROTATION_KEY: KeyMap = {
  NONE: 'simulatorAdmin.vault.rotation.none',
  FRESH: 'simulatorAdmin.vault.rotation.fresh',
  DUE_SOON: 'simulatorAdmin.vault.rotation.dueSoon',
  OVERDUE: 'simulatorAdmin.vault.rotation.overdue',
};

export const ROTATION_COLOR: StatusColorMap = { NONE: 'default', FRESH: 'success', DUE_SOON: 'warning', OVERDUE: 'error' };

/** The statuses the server can filter on: an expired account is still stored as active. */
export const STORED_STATUS_KEY: KeyMap = { ACTIVE: 'simulatorAdmin.vault.state.active', REVOKED: 'simulatorAdmin.vault.state.revoked' };

/** Whether somebody types these details: a guest and a person-assisted account have none. */
export const hasSignInDetails = (authType: string): boolean => authType === 'EMAIL_PASSWORD' || authType === 'PHONE_PASSWORD';

/** What an account is now: an expired one is no longer usable, whatever its stored status. */
export const stateOf = (account: { status: string; expired: boolean }): string =>
  account.status === 'ACTIVE' && account.expired ? 'EXPIRED' : account.status;
