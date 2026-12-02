import { useCallback } from 'react';
import type { OperationVariables, TypedDocumentNode } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { errorCode } from '../common/format';
import { reportFailure } from '../common/notify';
import type { ClickstreamConfig } from './queries';
import { useClickstreamConfig } from './useClickstreamConfig';

/**
 * A configuration change: runs the mutation, puts the configuration it
 * answered with in place, and says so. A CONFLICT (a newer version was saved
 * in between) is reported as such and the newest configuration is read
 * again, so the next try is made against it. Resolves whether it saved.
 */
export function useConfigChange<K extends string, V extends OperationVariables>(document: TypedDocumentNode<Record<K, ClickstreamConfig>, V>, field: K) {
  const { t } = useTranslation();
  const { apply, refetch } = useClickstreamConfig();
  const [mutate, state] = useMutation(document);
  // Apollo types the options tuple per document; this hook is generic over the document, so it calls through one plain signature.
  const send = mutate as unknown as (options: { variables: V }) => Promise<{ data?: Record<K, ClickstreamConfig> | null }>;
  const run = useCallback(
    async (variables: V): Promise<boolean> => {
      try {
        const { data } = await send({ variables });
        apply(data?.[field]);
        notifySuccess(t('analytics.clickstream.state.saved'));
        return true;
      } catch (error) {
        reportFailure(t)(error);
        if (errorCode(error) === 'CONFLICT') await refetch();
        return false;
      }
    },
    [send, apply, field, refetch, t]
  );
  return { run, busy: state.loading };
}
