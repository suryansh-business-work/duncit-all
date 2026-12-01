import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { errorMessage } from './format';

export interface ActionOptions {
  /** Said when it worked. */
  done?: string;
  /** Queries read again afterwards, by operation name. */
  refetch?: string[];
}

/** One write at a time, its refusal shown as the server says it. Answers the data, or null when it did not work. */
export function useAction() {
  const client = useApolloClient();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const act = useCallback(
    async <T,>(mutation: DocumentNode, variables: Record<string, unknown>, { done, refetch = [] }: ActionOptions = {}): Promise<T | null> => {
      setBusy(true);
      try {
        const { data } = await client.mutate({ mutation, variables, refetchQueries: refetch });
        if (done) notifySuccess(done);
        return (data ?? null) as T | null;
      } catch (error: unknown) {
        notifyError(errorMessage(error, t('workflows.common.failed')));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [client, t]
  );
  return { act, busy };
}
