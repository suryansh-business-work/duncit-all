import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Fab } from '@/components/mobile/Fab';
import { IconButton } from '@/components/mobile/IconButton';
import { StateView } from '@/components/StateView';
import { TrackedView } from '@/components/clickstream';
import { MOBILE } from '@/constants/design';
import { useCardFacts } from '@/features/leads-list/cardFacts';
import { useLeadListSource } from '@/features/leads-list/listColumns';
import type { LeadListRow as Row } from '@/features/leads-list/listKinds';
import { useExcelFiles } from '@/features/leads-list/useExcelFiles';
import { useLeadListState } from '@/features/leads-list/useLeadListState';
import { useLeadSelection } from '@/features/leads-list/useLeadSelection';
import { useListEmailStatuses } from '@/features/leads-list/useListEmailStatuses';
import { ListTools } from '@/features/list-tools';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { LeadListHeader } from './LeadListHeader';
import { LeadListRow } from './LeadListRow';
import { LeadListRowSheets, type RowSheet } from './LeadListRowSheets';
import { LeadListSelectBar } from './LeadListSelectBar';
import { LeadListToolSheets, bulkEntity, type ToolSheet } from './LeadListToolSheets';
import { leadToolActions } from './leadToolActions';
import { useLeadListNavigation } from './useLeadListNavigation';
import { useListRefresh } from './useListRefresh';

const SCOPE = 'crm-app/LeadListScreen';

/**
 * Leads › one kind (the portal's Venue / Host / Ecomm / Creators / Community
 * Leads page): search, filters and what is applied on top, every page and
 * table tool in the app bar's ⋯, New lead as the floating button, and each
 * lead's card: tap to open, Call at the side, its ⋯ (or a long press) for
 * edit, note, follow-up, select and delete.
 */
export function LeadListScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { kind } = useRoute<RouteProp<AppStackParamList, 'LeadList'>>().params;
  const go = useLeadListNavigation(kind);
  const state = useLeadListState(kind, t);
  const { definition, list, nearbyOn } = state;
  const source = useLeadListSource(state, t);
  const cards = useCardFacts(kind, nearbyOn);
  const statuses = useListEmailStatuses(list.rows, cards.shown.has('email'));
  const selection = useLeadSelection(list.view);
  const excel = useExcelFiles(bulkEntity(kind), t);
  const [sheet, setSheet] = useState<ToolSheet>(null);
  const [rowSheet, setRowSheet] = useState<RowSheet>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const { navigation } = go;
  const { pulling, pull, reload } = useListRefresh(list.refresh, definition.table, SCOPE);
  const onListScroll = useClickstreamScroll('lead-list');
  const done = (message: string) => {
    setStatus(message);
    reload();
  };

  useEffect(() => {
    navigation.setOptions({
      title: t(definition.copy.title),
      headerRight: () => (
        <IconButton
          icon={{ name: 'more-vert' }}
          label={t('crmApp.mobile.pageTools')}
          color={theme.onPrimary?.val}
          onPress={() => setToolsOpen(true)}
          testID="lead-list-tools-open"
        />
      ),
    });
  }, [navigation, t, definition, theme.onPrimary?.val]);
  const openActions = useCallback((row: Row) => setRowSheet({ name: 'actions', row }), []);
  const openQuality = useCallback((row: Row) => setRowSheet({ name: 'quality', row }), []);

  return (
    <YStack flex={1}>
      <FlatList
        style={{ flex: 1, backgroundColor: theme.background?.val }}
        data={list.rows}
        keyExtractor={(row) => row.id}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        onScroll={onListScroll}
        scrollEventThrottle={120}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={theme.accentText?.val} />
        }
        initialNumToRender={10}
        windowSize={7}
        contentContainerStyle={{
          padding: 16,
          gap: 8,
          paddingBottom: MOBILE.fab + MOBILE.gutter * 2,
        }}
        ListHeaderComponent={
          <LeadListHeader
            state={state}
            status={status}
            busy={excel.busy !== null}
            error={excel.error ?? statuses.error}
            onFilters={() => setSheet('filters')}
            onNearby={() => setSheet('nearby')}
          />
        }
        renderItem={({ item, index }) => (
          <TrackedView
            trackId={`lead-${item.id}`}
            entityType={kind}
            entityId={item.id}
            listPosition={index}
          >
            <LeadListRow
              row={item}
              facts={cards.shown}
              statuses={statuses}
              selecting={selection.selecting}
              ticked={selection.ticks.has(item.id)}
              onOpen={go.open}
              onCall={go.call}
              onMore={openActions}
              onQuality={openQuality}
              onToggle={selection.ticks.toggle}
            />
          </TrackedView>
        )}
        ListEmptyComponent={
          <StateView
            loading={list.loading}
            error={list.error}
            empty={t(definition.copy.empty)}
            emptyIcon="person-search"
            onRetry={reload}
          />
        }
        ListFooterComponent={
          list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
        }
      />
      {selection.selecting ? null : (
        <Fab
          icon="add"
          label={t(definition.copy.newLead)}
          onPress={go.create}
          testID="lead-list-new"
        />
      )}
      <LeadListSelectBar selection={selection} source={source} onStarted={reload} />
      <ListTools
        source={source}
        actions={leadToolActions(
          definition,
          {
            nearbyOn,
            onManageServices: go.services,
            onFillWithAi: () => setSheet('ai'),
            onImport: () => setSheet('import'),
            onExcelFile: (file) => fireAndForget(excel.share(file), logs.crmApp, SCOPE, 'excel'),
            onNearby: () => setSheet('nearby'),
            onRecalculate: () => setSheet('recalculate'),
            onSelect: selection.start,
            onCards: () => setSheet('cards'),
          },
          t,
        )}
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        onChanged={reload}
        testID="lead-list-tools"
      />
      <LeadListToolSheets
        sheet={sheet}
        kind={kind}
        state={state}
        cards={cards}
        onClose={() => setSheet(null)}
        onStatus={setStatus}
        onDone={done}
      />
      <LeadListRowSheets
        kind={kind}
        sheet={rowSheet}
        go={go}
        onSheet={setRowSheet}
        onSelect={(row) => selection.ticks.toggle(row.id)}
        onDeleted={done}
      />
    </YStack>
  );
}
