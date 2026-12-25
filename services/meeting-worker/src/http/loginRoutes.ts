import type { LoginMonitor } from '../login.ts';
import type { Route } from './app.ts';

/** Is the notetaker's Google account still signed in? Asked by the API server. */
export function loginRoutes(monitor: LoginMonitor): Route[] {
  return [
    { method: 'GET', path: '/login', handler: () => monitor.status() },
    { method: 'POST', path: '/login/check', handler: () => monitor.check() },
  ];
}
