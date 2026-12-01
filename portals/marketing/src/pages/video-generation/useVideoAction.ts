import { useCallback } from 'react';
import type { DocumentNode } from 'graphql';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';

interface Options {
  /** Said once it worked; nothing when left out. */
  done?: string;
  /** Operations read again afterwards. */
  refetch?: string[];
}

/**
 * One thing a person does here: run the mutation, say it worked or why it did
 * not, and answer whether it did. The server's own words are what is said, so a
 * locked gate reads the same here as anywhere else.
 */
export function useVideoAction<Result>(document: DocumentNode, { done, refetch }: Options = {}) {
  const { t } = useTranslation();
  const [mutate, { loading }] = useMutation<Result>(document, refetch ? { refetchQueries: refetch } : {});
  const run = useCallback(
    async (variables: Record<string, unknown> = {}): Promise<Result | null> => {
      try {
        const { data } = await mutate({ variables });
        if (done) notifySuccess(done);
        return data ?? null;
      } catch (error) {
        logs.portal.marketing.error('videoGeneration', 'action', { error });
        notifyError(parseApiError(error, t('marketing.videoGen.actionFailed')));
        return null;
      }
    },
    [done, mutate, t]
  );
  return { run, busy: loading };
}
