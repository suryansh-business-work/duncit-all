import { useCallback } from 'react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

/**
 * Runs one server call: the success toast when it worked, the server's own
 * words in an error toast when it did not. Resolves to the result, or to
 * undefined when it failed, so the caller never has to catch.
 */
export function useRun() {
  return useCallback(async <T>(work: () => Promise<T>, success?: string): Promise<T | undefined> => {
    try {
      const result = await work();
      if (success) notifySuccess(success);
      return result;
    } catch (error) {
      notifyError(parseApiError(error));
      return undefined;
    }
  }, []);
}
