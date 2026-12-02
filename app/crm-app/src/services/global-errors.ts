import { installNativeErrorCapture, logs } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT, redactSensitive } from '@duncit/utils';

import { navigationRef } from '@/navigation/navigationRef';
import { appVersion } from '@/services/feedback';

/**
 * Every JavaScript error React Native's global handler sees (fatal or not) and
 * every unhandled promise rejection, logged as one scrubbed, flood-guarded
 * `globalError` row — the same capture as the member app (twin file) and the
 * web surfaces. Called once from index.js, before the app registers;
 * independent of the clickstream notice, which only gates usage analytics.
 */
export function installGlobalErrorCapture(): () => void {
  return installNativeErrorCapture({
    logger: logs.crmApp,
    component: GLOBAL_ERROR_COMPONENT,
    redact: redactSensitive,
    release: appVersion(),
    navigation: navigationRef,
    isDev: __DEV__,
  });
}
