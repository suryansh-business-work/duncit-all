import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import type { WaLog } from '@/features/wa/types';
import { useSelection } from '@/features/wa/useSelection';
import { useWaLogs } from '@/features/wa/useWaLogs';
import { useTranslation } from '@/hooks/useTranslation';
import { BulkBar } from '../BulkBar';
import { LogDetailSheet } from './LogDetailSheet';
import { LogFilters } from './LogFilters';
import { LogRow } from './LogRow';
import { ResolveLogsDialog } from './ResolveLogsDialog';

/** Errors and warnings of the WhatsApp gateway, each with what to do about it — the portal's Logs dialog. */
export function WaLogsScreen() {
  const { t } = useTranslation();
  const state = useWaLogs();
  const { list } = state;
  const picked = useSelection(
    { search: `${state.view}/${state.level}/${state.source}/${state.search.trim()}` },
    list.total,
  );
  const [current, setCurrent] = useState<WaLog | null>(null);
  const [resolving, setResolving] = useState<readonly string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, 'crm-app/WaLogs', 'refresh'),
    [refresh],
  );
  const openIds = list.rows
    .filter((log) => picked.has(log.id) && !log.resolved_at)
    .map((log) => log.id);

  const resolved = (count: number) => {
    setStatus(t('crmWaGen.logs.resolved', { count }));
    setResolving([]);
    setCurrent(null);
    picked.clear();
    reload();
  };

  return (
    <YStack flex={1} backgroundColor="$background">
      <FlatList
        data={list.rows}
        extraData={picked.ids}
        keyExtractor={(log) => log.id}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        refreshing={false}
        onRefresh={reload}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, paddingBottom: MOBILE.gutter }}
        ListHeaderComponent={<LogFilters state={state} status={status} />}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: MOBILE.gutter }}>
            <LogRow
              log={item}
              ticked={picked.has(item.id)}
              onToggle={picked.toggle}
              onOpen={setCurrent}
            />
          </View>
        )}
        ListEmptyComponent={
          <StateView
            loading={list.loading}
            error={list.error}
            empty={t('crmWaGen.logs.empty')}
            emptyIcon="task-alt"
            onRetry={reload}
          />
        }
        ListFooterComponent={
          list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
        }
        testID="wa-logs-list"
      />
      {openIds.length > 0 ? (
        <BulkBar
          label={t('crmWaGen.logs.title')}
          status={t('crmWaGen.bulk.selected', { count: openIds.length })}
          selection={picked}
          clearLabel={t('crmWaGen.bulk.clear')}
          actions={[
            {
              key: 'resolve',
              label: t('crmWaGen.logs.resolveMany', { count: openIds.length }),
              icon: 'task-alt',
              onPress: () => setResolving(openIds),
            },
          ]}
          testID="wa-logs-bar"
        />
      ) : null}
      {current ? (
        <LogDetailSheet
          log={current}
          onChanged={(log) => {
            setCurrent(log);
            reload();
          }}
          onResolve={() => setResolving([current.id])}
          onClose={() => setCurrent(null)}
        />
      ) : null}
      {resolving.length > 0 ? (
        <ResolveLogsDialog ids={resolving} onClose={() => setResolving([])} onResolved={resolved} />
      ) : null}
    </YStack>
  );
}
