import { z } from 'zod';
import type { SimulatorBrowser, SimulatorEnvironment, SimulatorNetworkProfile, SimulatorSessionInput, SimulatorSessionMode } from '@duncit/gql-types';

/** The account choice that signs nobody in. */
export const GUEST = 'GUEST';
/** The browser and network choice that leaves it to the device profile. */
export const FROM_DEVICE = 'DEVICE';

export interface SessionMessages {
  applicationRequired: string;
  deviceRequired: string;
  accountRequired: string;
  startPath: string;
  startPathLong: string;
  confirmProduction: string;
}

const PATH_MAX = 300;

const isPath = (value: string): boolean => value === '' || (value.startsWith('/') && !value.includes(' '));

/** A path inside the application, such as /pods. The server checks it again. */
export const pathRule = (messages: Pick<SessionMessages, 'startPath' | 'startPathLong'>) =>
  z.string().trim().max(PATH_MAX, messages.startPathLong).refine(isPath, messages.startPath);

export const sessionSchema = (messages: SessionMessages) =>
  z
    .object({
      environment: z.enum(['STAGING', 'PRODUCTION', 'DEVELOPMENT', 'LOCAL', 'CUSTOM']),
      application_id: z.string().min(1, messages.applicationRequired),
      device_id: z.string().min(1, messages.deviceRequired),
      browser: z.string(),
      account_id: z.string().min(1, messages.accountRequired),
      mode: z.enum(['MANUAL', 'AI', 'HYBRID']),
      orientation: z.enum(['PORTRAIT', 'LANDSCAPE']),
      network_profile: z.string(),
      start_path: pathRule(messages),
      confirm_production: z.boolean(),
      allow_changes: z.boolean(),
    })
    .refine((values) => values.environment !== 'PRODUCTION' || values.confirm_production, { path: ['confirm_production'], message: messages.confirmProduction });

export interface SessionValues {
  environment: SimulatorEnvironment;
  application_id: string;
  device_id: string;
  browser: string;
  account_id: string;
  mode: SimulatorSessionMode;
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  network_profile: string;
  start_path: string;
  confirm_production: boolean;
  allow_changes: boolean;
}

export const BLANK_SESSION: SessionValues = {
  environment: 'STAGING',
  application_id: '',
  device_id: '',
  browser: FROM_DEVICE,
  account_id: '',
  mode: 'MANUAL',
  orientation: 'PORTRAIT',
  network_profile: FROM_DEVICE,
  start_path: '',
  confirm_production: false,
  allow_changes: false,
};

const chosen = <T extends string>(value: string): T | null => (value === FROM_DEVICE ? null : (value as T));

/** The form as the server takes it. What only means something on production is sent only for it. */
export function toSessionInput(values: SessionValues): SimulatorSessionInput {
  const production = values.environment === 'PRODUCTION';
  return {
    application_id: values.application_id,
    device_id: values.device_id,
    account_id: values.account_id === GUEST ? null : values.account_id,
    mode: values.mode,
    browser: chosen<SimulatorBrowser>(values.browser),
    orientation: values.orientation,
    network_profile: chosen<SimulatorNetworkProfile>(values.network_profile),
    start_path: values.start_path,
    confirm_production: production && values.confirm_production,
    allow_changes: production && values.allow_changes,
  };
}
