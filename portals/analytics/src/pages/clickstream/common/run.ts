import { createLogger, fireAndForget } from '@duncit/logs';

/**
 * Starts a promise the page does not wait for (a retry, a button's action),
 * logging a rejection against the Clickstream page and the component that
 * started it instead of dropping it.
 */
const logger = createLogger('portal');

export function run(promise: Promise<unknown>, component: string): void {
  fireAndForget(promise, logger, 'clickstream', component);
}
