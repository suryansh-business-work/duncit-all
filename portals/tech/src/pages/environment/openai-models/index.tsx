import { useCallback, useMemo, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import DefaultsCard from './DefaultsCard';
import ModelsTable from './ModelsTable';
import SyncBar from './SyncBar';
import { CostLimitsCard } from './cost-limits';
import { OPENAI_MODEL_CATALOG } from './queries';
import { useModelActions } from './useModelActions';

/**
 * Environment › OpenAI › Models: the models the key can use, read live from
 * OpenAI — which ones the consoles offer, the default and the effort of each
 * kind of work, what they cost and what to watch out for.
 */
export default function OpenAiModelsPanel() {
  const refetchRef = useRef<(() => void) | null>(null);
  const refreshTable = useCallback(() => refetchRef.current?.(), []);
  const { data, loading, error } = useQuery(OPENAI_MODEL_CATALOG, { fetchPolicy: 'cache-and-network' });
  const { toggle, setEffort, setDefault, syncNow, syncing, pending, refresh } = useModelActions(refreshTable);
  const tableActions = useMemo(() => ({ toggle, setEffort, pending }), [toggle, setEffort, pending]);
  const catalog = data?.openAiModelCatalog;

  return (
    <QueryGuard loading={loading && !catalog} error={catalog ? undefined : error} errorText={parseApiError(error)}>
      {catalog ? (
        <Stack spacing={2.5} data-testid="openai-models-panel">
          <SyncBar catalog={catalog} syncing={syncing} onSync={syncNow} />
          <DefaultsCard defaults={catalog.defaults} actions={{ setDefault, pending }} />
          <ModelsTable actions={tableActions} refetchRef={refetchRef} />
          <CostLimitsCard catalog={catalog} onSaved={refresh} />
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
