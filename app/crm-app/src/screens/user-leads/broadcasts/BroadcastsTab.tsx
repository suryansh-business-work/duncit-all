import { useMemo, type ReactElement } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { waBroadcastStatusView, waKindKey } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { broadcastColumns } from '@/features/wa-leads/columns';
import type { BroadcastRowData } from '@/features/wa-leads/types';
import { useBroadcasts } from '@/features/wa-leads/useBroadcasts';
import { waWhen } from '@/features/wa/when';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { CodeChip } from '@/screens/wa/CodeChip';
import { WaListControls } from '@/screens/wa/WaListControls';
import { BroadcastProgress } from './BroadcastProgress';

function BroadcastRow({ row, onOpen }: Readonly<{ row: BroadcastRowData; onOpen: () => void }>) {
  const { t } = useTranslation();
  const counts = [
    `${t('crmWaLeads.broadcast.failed')}: ${row.failed}`,
    `${t('crmWaLeads.broadcast.skipped')}: ${row.skipped}`,
    `${t('crmWaLeads.broadcast.replied')}: ${row.replied}`,
    `${t('crmWaLeads.broadcast.daysLeft')}: ${row.days_left}`,
  ].join(' · ');
  const next = row.next_send_at
    ? `${t('crmWaLeads.broadcast.nextSend')}: ${waWhen(t, row.next_send_at)}`
    : '';
  return (
    <YStack
      {...SURFACE}
      role="button"
      aria-label={row.name}
      onPress={onOpen}
      pressStyle={{ backgroundColor: '$soft' }}
      gap="$2"
      testID={`wa-broadcast-${row.id}`}
    >
      <XStack gap="$2" alignItems="center">
        <Text flex={1} fontWeight="700">
          {row.name}
        </Text>
        <CodeChip view={waBroadcastStatusView(row.status)} />
      </XStack>
      <BroadcastProgress row={row} />
      <Text color="$muted" fontSize="$2">
        {counts}
      </Text>
      {next ? (
        <Text color="$muted" fontSize="$2">
          {next}
        </Text>
      ) : null}
      <Text color="$muted" fontSize="$2">
        {[t(waKindKey(row.kind)), row.created_by_name, waWhen(t, row.created_at)]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </YStack>
  );
}

/** Every bulk send, newest first. */
export function BroadcastsTab({ top }: Readonly<{ top: ReactElement }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const broadcasts = useBroadcasts();
  const { list } = broadcasts;
  const columns = useMemo(() => broadcastColumns(t), [t]);
  const reload = () =>
    fireAndForget(list.refresh(), logs.crmApp, 'crm-app/WaBroadcasts', 'refresh');
  useReturnFocus(reload);
  return (
    <FlatList
      style={{ flex: 1 }}
      data={list.rows}
      keyExtractor={(row) => row.id}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshing={false}
      onRefresh={reload}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
      testID="wa-broadcasts"
      ListHeaderComponent={
        <YStack gap="$3" marginBottom="$2">
          {top}
          <StatusBox tone="info" message={t('crmWaLeads.broadcast.howTo')} />
          <WaListControls
            id="crm-wa-broadcasts"
            label={t('crmWaLeads.page.tabBroadcasts')}
            columns={columns}
            state={broadcasts}
            searchPlaceholder={t('crmWaLeads.broadcast.search')}
            testID="wa-broadcasts"
          />
        </YStack>
      }
      renderItem={({ item }) => (
        <BroadcastRow
          row={item}
          onOpen={() => navigation.navigate('WaBroadcast', { id: item.id })}
        />
      )}
      ListEmptyComponent={
        <StateView
          loading={list.loading}
          error={list.error}
          empty={t('crmWaLeads.broadcast.empty')}
          emptyIcon="campaign"
          onRetry={reload}
        />
      }
    />
  );
}
