import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { firstGraphQLError } from '@duncit/utils';

export interface ActionCopy {
  /** The screen, for the log line. */
  where: string;
  /** The operation, for the log line. */
  action: string;
  /** The toast once it worked. */
  success: string;
  /** The toast when the server gave no message of its own. */
  failure: string;
}

/**
 * Runs one write from an Employee console screen: a success toast when it
 * lands; when it does not, the server's own message (it explains a refused
 * leave or bank change better than any fallback), a log line without the
 * values sent, and false so the dialog stays open.
 */
export async function runAction(task: () => Promise<unknown>, copy: ActionCopy): Promise<boolean> {
  try {
    await task();
    notifySuccess(copy.success);
    return true;
  } catch (failure) {
    const graphQLError = firstGraphQLError(failure);
    logs.portal.employee.error(copy.where, copy.action, { error: failure, code: graphQLError?.extensions?.code });
    notifyError(graphQLError?.message ?? copy.failure);
    return false;
  }
}
