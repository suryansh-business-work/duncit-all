import { useCallback, useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

/** Pull to refresh: the spinner stays until `refresh` settles; spread onto a FlatList or a RefreshControl. */
export function usePullRefresh(refresh: () => Promise<unknown>, scope: string) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fireAndForget(
      refresh().finally(() => setRefreshing(false)),
      logs.crmApp,
      scope,
      'pullRefresh',
    );
  }, [refresh, scope]);
  return { refreshing, onRefresh };
}
