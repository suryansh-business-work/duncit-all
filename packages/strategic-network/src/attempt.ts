import { notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';

/** Run one action and say what went wrong when it fails; true when it worked. */
export async function attempt(work: () => Promise<unknown>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    notifyError(parseApiError(error));
    return false;
  }
}

/** What a mutation answered. An empty answer is a failure, never a silent success; with no message of its own, the shared "try again" copy shows. */
export function answerOf<T>(result: { data?: T | null }): T {
  if (!result.data) throw new Error();
  return result.data;
}
