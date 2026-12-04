import { configureLogs, createLogger, httpTransport, installBrowserErrorCapture, toPortalKey } from '@duncit/logs';
import type { LevelFns } from '@duncit/logs';
import { getOrCreateDuid } from '@duncit/user-core';
import { GLOBAL_ERROR_COMPONENT, redactSensitive } from '@duncit/utils';

/**
 * Ship structured, file-level logs to SignOz (via the server /logs ingest).
 * environment + url + host are auto-detected from the browser at each call.
 * `portal` stamps the portal identity on every log — including shared/generic
 * loggers — so the telemetry Bugs view and SigNoz dashboards slice by portal.
 * toPortalKey: the PORTALS name, so `partners` and `partners-app` never split.
 *
 * The session token and device id ride along as headers, exactly as on a
 * GraphQL call, so the server can attribute the log to the operator who was
 * signed in. Identity is read from the verified token, never from the body.
 *
 * Errors no boundary caught (an event handler, a timer, a stray promise) are
 * captured too — one scrubbed, flood-guarded row each, for every console.
 *
 * Returns the portal's bound logger, for the root error boundary.
 */
export function configurePortalLogs(graphqlUrl: string, tokenKey: string, key: string): LevelFns {
  configureLogs(
    httpTransport(graphqlUrl.replace(/\/graphql$/, '/logs'), {
      getToken: () => localStorage.getItem(tokenKey),
      getDeviceId: getOrCreateDuid,
    }),
    { platform: 'web', portal: toPortalKey(key) },
  );
  const portalLog = createLogger('portal', toPortalKey(key));
  installBrowserErrorCapture({ logger: portalLog, component: GLOBAL_ERROR_COMPONENT, redact: redactSensitive });
  return portalLog;
}
