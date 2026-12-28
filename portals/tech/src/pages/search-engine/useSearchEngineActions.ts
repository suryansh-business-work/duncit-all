import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from '@apollo/client';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { notify, notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import {
  REBUILD_SEARCH_INDEXES,
  RETRY_SEARCH_FAILURES,
  ROLL_BACK_SEARCH_INDEX,
  SEARCH_ENGINE_COMPARE,
  SET_SEARCH_ENGINE_MODE,
  SET_SEARCH_ENGINE_SYNONYMS,
  type SearchEngineComparison,
  type SearchEngineMode,
} from './queries';

/** Every change this page can make: asked first where searches are affected, then reported and reloaded. */
export function useSearchEngineActions(reload: () => Promise<unknown>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (work: () => Promise<unknown>) => {
      setBusy(true);
      try {
        await work();
      } catch (error) {
        notifyError(parseApiError(error));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const change = useCallback(
    (mutation: DocumentNode, variables: Record<string, unknown>, done: string) =>
      run(async () => {
        await client.mutate({ mutation, variables });
        notifySuccess(done);
        await reload();
      }),
    [client, reload, run],
  );

  const setMode = useCallback(
    async (mode: SearchEngineMode) => {
      const toMongo = mode === 'MONGO';
      const agreed = await confirm({
        title: t(toMongo ? 'tech.searchEngine.toMongoTitle' : 'tech.searchEngine.toOpenSearchTitle'),
        message: t(toMongo ? 'tech.searchEngine.toMongoBody' : 'tech.searchEngine.toOpenSearchBody'),
        confirmLabel: t('tech.searchEngine.switch'),
        destructive: toMongo,
      });
      if (agreed) await change(SET_SEARCH_ENGINE_MODE, { mode }, t('tech.searchEngine.modeSaved'));
    },
    [change, confirm, t],
  );

  const rebuild = useCallback(
    (entity?: string) => change(REBUILD_SEARCH_INDEXES, { entities: entity ? [entity] : null }, t('tech.searchEngine.rebuildAsked')),
    [change, t],
  );

  const rollBack = useCallback(
    async (entity: string) => {
      const agreed = await confirm({
        title: t('tech.searchEngine.rollBackTitle', { vars: { entity } }),
        message: t('tech.searchEngine.rollBackBody'),
        confirmLabel: t('tech.searchEngine.rollBack'),
      });
      if (agreed) await change(ROLL_BACK_SEARCH_INDEX, { entity }, t('tech.searchEngine.rollBackAsked'));
    },
    [change, confirm, t],
  );

  const compare = useCallback(
    (entity: string) =>
      run(async () => {
        const { data } = await client.query<{ searchEngineCompare: SearchEngineComparison }>({
          query: SEARCH_ENGINE_COMPARE,
          variables: { entity },
          fetchPolicy: 'no-cache',
        });
        const result = data?.searchEngineCompare;
        if (!result) return;
        const vars = {
          entity,
          compared: String(result.compared),
          different: String(result.different),
          opensearch: String(result.opensearch_ms),
          mongo: String(result.mongo_ms),
        };
        if (result.different > 0) notify(t('tech.searchEngine.compareDifferent', { vars }), 'warning');
        else notifySuccess(t('tech.searchEngine.compareSame', { vars }));
      }),
    [client, run, t],
  );

  const saveSynonyms = useCallback((groups: string[][]) => change(SET_SEARCH_ENGINE_SYNONYMS, { groups }, t('tech.searchEngine.synonymsSaved')), [change, t]);
  const retryFailures = useCallback(() => change(RETRY_SEARCH_FAILURES, {}, t('tech.searchEngine.retryAsked')), [change, t]);

  return { busy, setMode, rebuild, rollBack, compare, saveSynonyms, retryFailures };
}
