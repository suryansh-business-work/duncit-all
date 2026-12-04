import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { errorCode, type Translate } from './format';

/**
 * Tells the person a change failed. A CONFLICT (someone saved a newer
 * configuration in between) says to reload rather than repeating the
 * server's words.
 */
export function reportFailure(t: Translate) {
  return (error: unknown): void => {
    notifyError(errorCode(error) === 'CONFLICT' ? t('analytics.clickstream.config.conflict') : parseApiError(error));
  };
}

/** Reports a failure and rethrows it, so a dialog waiting on it stays open for another try. */
export function failLoudly(t: Translate) {
  const report = reportFailure(t);
  return (error: unknown): never => {
    report(error);
    throw error;
  };
}

/** Runs a save: a success toast and true, or the failure reported and false — never an unhandled rejection. */
export async function saved(t: Translate, work: Promise<unknown>, success: string): Promise<boolean> {
  try {
    await work;
    notifySuccess(success);
    return true;
  } catch (error) {
    reportFailure(t)(error);
    return false;
  }
}
