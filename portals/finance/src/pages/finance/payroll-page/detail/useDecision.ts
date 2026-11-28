import { useCallback, useRef, useState } from 'react';
import type { DocumentNode } from 'graphql';
import type { OperationVariables } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { firstGraphQLError, parseApiError } from '@duncit/utils';

interface DecisionHandlers {
  /** The decision went through: close the dialog and re-read the run. */
  onDone: () => void;
  /**
   * The server answered CONFLICT — the run or salary changed after it was
   * opened. Re-read it so the dialog shows the current figures beside the
   * server's message; nothing was sent.
   */
  onStale: () => void;
}

/**
 * One payroll decision sent from a dialog — release, send back, pay a held
 * salary. A second press while the first is in flight is ignored (two clicks
 * in one frame land before `busy` can render), a refusal stays in the dialog
 * with the server's reason, and success announces itself.
 */
export function useDecision<TVars extends OperationVariables>(document: DocumentNode, successText: string, { onDone, onStale }: DecisionHandlers) {
  const [mutate, { loading }] = useMutation<unknown, TVars>(document);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = useCallback(
    async (variables: TVars) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setError(null);
      try {
        await mutate({ variables });
        notifySuccess(successText);
        onDone();
      } catch (e) {
        logs.portal.finance.warn('PayrollRunPage', 'decision', { error: e });
        setError(parseApiError(e));
        if (firstGraphQLError(e)?.extensions?.code === 'CONFLICT') onStale();
      } finally {
        inFlight.current = false;
      }
    },
    [mutate, successText, onDone, onStale],
  );

  return { submit, busy: loading, error };
}
