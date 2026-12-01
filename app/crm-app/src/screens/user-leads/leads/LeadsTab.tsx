import { useCallback, useState, type ReactElement } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useOnLeadEvents } from '@/features/wa-leads/leadEvents';
import { useLeadFacets } from '@/features/wa-leads/useLeadFacets';
import { useUserLeads } from '@/features/wa-leads/useUserLeads';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import { useAiTagging } from '@/features/wa/useAiTagging';
import { useWaLists } from '@/features/wa/useWaLists';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { FilterSheet } from '../filter/FilterSheet';
import { BulkEditSheet } from './BulkEditSheet';
import { DeleteLeadsDialog } from './DeleteLeadsDialog';
import { LeadRow } from './LeadRow';
import { LeadsBulkBar } from './LeadsBulkBar';
import { LeadsTools } from './LeadsTools';
import { SelectRowsSheet } from './SelectRowsSheet';

type Panel = 'filter' | 'edit' | 'delete' | 'rows' | null;
const SCOPE = 'crm-app/UserLeads';

interface Props {
  /** The screen's header, drawn above the list. */
  top: ReactElement;
  /** The counters changed too. */
  onChanged: () => void;
}

/** The leads with their advanced filter, quick chips and what can be done with many at once. */
export function LeadsTab({ top, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const leads = useUserLeads();
  const { list, picked, filtered } = leads;
  const { facets, suggestions, refetch: refetchFacets } = useLeadFacets();
  const { lists, manual } = useWaLists();
  const { filter, listId, setFilter } = useLeadsView();
  const [panel, setPanel] = useState<Panel>(null);
  const [status, setStatus] = useState<string | null>(null);
  const close = () => setPanel(null);

  const { refresh } = list;
  const reload = useCallback(() => {
    fireAndForget(refresh(), logs.crmApp, SCOPE, 'refresh');
    fireAndForget(refetchFacets(), logs.crmApp, SCOPE, 'facets');
    onChanged();
  }, [refresh, refetchFacets, onChanged]);
  // Back from adding, editing, deleting or sending: show the list as it is now.
  useReturnFocus(reload);
  useOnLeadEvents({
    onSend: picked.clear,
    onDeleted: () => setStatus(t('crmWaLeads.table.deleted', { count: 1 })),
  });
  const tagging = useAiTagging(reload);
  const open = useCallback(
    (id: string) => navigation.navigate('UserLeadDetail', { id }),
    [navigation],
  );
  const done = (message: string) => {
    setStatus(message);
    setPanel(null);
    reload();
  };

  return (
    <YStack flex={1}>
      <FlatList
        style={{ flex: 1 }}
        data={list.rows}
        extraData={picked}
        keyExtractor={(row) => row.id}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        refreshing={false}
        onRefresh={reload}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
        testID="user-leads-list"
        ListHeaderComponent={
          <YStack gap="$3" marginBottom="$2">
            {top}
            <LeadsTools
              leads={leads}
              facets={facets}
              lists={lists}
              tagging={tagging}
              status={status}
              onFilters={() => setPanel('filter')}
              onChanged={reload}
            />
          </YStack>
        }
        renderItem={({ item }) => (
          <LeadRow
            lead={item}
            ticked={picked.has(item.id)}
            onToggle={picked.toggle}
            onOpen={open}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={list.loading}
            error={list.error}
            empty={filtered ? t('crmWaLeads.table.emptyFiltered') : t('crmWaLeads.table.empty')}
            emptyIcon="person-search"
            onRetry={list.refresh}
          />
        }
        ListFooterComponent={
          list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
        }
      />
      <LeadsBulkBar
        picked={picked}
        tagging={tagging}
        onEdit={() => setPanel('edit')}
        onDelete={() => setPanel('delete')}
        onSelectRows={() => setPanel('rows')}
      />
      {panel === 'rows' ? (
        <SelectRowsSheet
          total={picked.total}
          onClose={close}
          onSelect={(next) => {
            picked.selectRows(next);
            close();
          }}
        />
      ) : null}
      {panel === 'filter' ? (
        <FilterSheet
          filter={filter}
          listId={listId}
          facets={facets}
          onClose={close}
          onApply={(next) => {
            setFilter(next);
            close();
          }}
        />
      ) : null}
      {panel === 'edit' ? (
        <BulkEditSheet
          selection={picked.input()}
          count={picked.count}
          lists={manual}
          suggestions={suggestions}
          onClose={close}
          onSaved={(changed) => done(t('crmWaLeads.bulk.changed', { count: changed }))}
        />
      ) : null}
      {panel === 'delete' ? (
        <DeleteLeadsDialog
          ids={picked.ids}
          rows={
            picked.range || picked.all ? { selection: picked.input(), count: picked.count } : null
          }
          onClose={close}
          onDeleted={(deleted) => {
            picked.clear();
            done(t('crmWaLeads.table.deleted', { count: deleted }));
          }}
        />
      ) : null}
    </YStack>
  );
}
