import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fireAndForget, logs } from '@duncit/logs';

import { useTableSettled } from '@/features/background-jobs/useBackgroundJobs';

/**
 * Reading a listing again: on demand, pulled down, back from the editor or a
 * lead, and when a background job on its table (a bulk delete) ends.
 */
export function useListRefresh(refresh: () => Promise<void>, table: string, scope: string) {
  const [pulling, setPulling] = useState(false);
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, scope, 'refresh'),
    [refresh, scope],
  );
  const pull = () => {
    setPulling(true);
    fireAndForget(
      refresh().finally(() => setPulling(false)),
      logs.crmApp,
      scope,
      'pull',
    );
  };
  useFocusEffect(reload);
  useTableSettled(table, reload);
  return { pulling, pull, reload };
}
