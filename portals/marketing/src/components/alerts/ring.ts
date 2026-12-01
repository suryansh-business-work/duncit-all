import { logs } from '@duncit/logs';

/** The event that rang last in this browser, so ten open tabs make one sound. */
const RUNG_KEY = 'duncit.marketing.alerts.rung';

/** Whether this tab is the one that rings for an event. */
export function claimRing(alertId: string): boolean {
  try {
    if (localStorage.getItem(RUNG_KEY) === alertId) return false;
    localStorage.setItem(RUNG_KEY, alertId);
  } catch (error) {
    // Storage may be blocked: every tab then rings, which is better than none.
    logs.portal.marketing.warn('alerts', 'claimRing', { error });
  }
  return true;
}
