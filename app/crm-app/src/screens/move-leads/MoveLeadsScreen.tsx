import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_MOVE_LEAD_TYPE_KEY } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { ActionBar } from '@/components/mobile/ActionBar';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useTableSettled } from '@/features/background-jobs/useBackgroundJobs';
import { NEWEST_FIRST, moveListColumns } from '@/features/lead-move/moveColumns';
import { useLeadsToMove, useMoveLeads, type LeadToMove } from '@/features/lead-move/useMoveLeads';
import type { ListSource } from '@/features/list-tools';
import {
  MOVE_LEADS_LIMITS,
  MoveLeadsForm,
  useMoveLeadsForm,
  type MoveLeadsSubmit,
} from '@/forms/move-leads';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MoveLeadRow } from './MoveLeadRow';
import { MoveLeadsIntro } from './MoveLeadsIntro';
import { MoveLeadsListHead } from './MoveLeadsListHead';
import { MoveLeadsResult } from './MoveLeadsResult';

const SCOPE = 'crm-app/MoveLeads';
/** The server query behind the picker. */
const TABLE = 'crmLeadsToMove';

/**
 * CRM › Tools › Move leads: leads filed under the wrong lead type — a host
 * saved as a venue lead, a creator saved as a community — moved to the type
 * they really are. The portal page on the phone: the two types and a reason,
 * the leads to tick, a yes-or-no, and how the move went.
 */
export function MoveLeadsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const listRef = useRef<FlatList<LeadToMove>>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(NEWEST_FIRST);
  const moves = useMoveLeads();
  const { ticked, toggle, clear, pending, result } = moves;
  const form = useMoveLeadsForm(moves.ask);
  const leads = useLeadsToMove(form.from, search, sort);
  const { refresh, rows, total, view, fetchPage } = leads;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, SCOPE, 'refresh'),
    [refresh],
  );
  useTableSettled(TABLE, reload);
  const source = useMemo<ListSource<LeadToMove>>(
    () => ({
      id: `crm-move-leads-${view.entity_type}`,
      label: t('crm.moveLeads.tableLabel'),
      columns: moveListColumns(t),
      rows,
      total,
      fetchPage,
      table: { name: TABLE, variables: view },
    }),
    [t, rows, total, fetchPage, view],
  );
  // Ticks belong to the type they were made in.
  useEffect(() => clear(), [form.from, clear]);

  const move = async (values: MoveLeadsSubmit) => {
    if (!(await moves.move(values))) return;
    // The result is at the top of the list; the Move button is under the thumb.
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    await leads.refresh();
  };

  const count = ticked.size;
  const tooMany = count > MOVE_LEADS_LIMITS.leads;
  const counted = tooMany
    ? t('crm.moveLeads.tooMany', { vars: { max: MOVE_LEADS_LIMITS.leads } })
    : t('crmApp.moveLeads.selected', { count });

  return (
    <YStack flex={1} backgroundColor="$background">
      <FlatList
        ref={listRef}
        testID="move-list"
        style={{ flex: 1 }}
        data={leads.rows}
        extraData={ticked}
        keyExtractor={(row) => row.id}
        onEndReached={leads.loadMore}
        onEndReachedThreshold={0.4}
        refreshing={false}
        onRefresh={leads.refresh}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
        ListHeaderComponent={
          <YStack gap="$3" marginBottom="$2">
            {result ? (
              <MoveLeadsResult
                result={result}
                onOpen={(id) => navigation.navigate('LeadDetail', { kind: result.to, id })}
                onClose={moves.closeResult}
              />
            ) : null}
            <MoveLeadsIntro />
            <Card title={t('crm.moveLeads.subtitle')}>
              <MoveLeadsForm control={form.control} from={form.from} />
            </Card>
            <MoveLeadsListHead
              source={source}
              search={search}
              onSearch={setSearch}
              sort={sort}
              onSort={setSort}
              ticked={ticked}
              onTickAll={moves.tickAll}
              onChanged={reload}
            />
          </YStack>
        }
        renderItem={({ item }) => (
          <MoveLeadRow row={item} ticked={ticked.has(item.id)} onToggle={toggle} />
        )}
        ListEmptyComponent={
          <StateView
            loading={leads.loading}
            error={leads.error}
            empty={t('crm.moveLeads.empty')}
            onRetry={leads.refresh}
          />
        }
        ListFooterComponent={
          leads.rows.length > 0 && leads.loading ? <StateView loading inline /> : null
        }
      />
      <ActionBar layout="buttons" testID="move-bar">
        <XStack flex={1} alignItems="center" gap="$3" paddingHorizontal="$2">
          <Text
            flex={1}
            color={tooMany ? '$danger' : '$muted'}
            fontSize="$2"
            role="status"
            aria-live="polite"
            testID="move-status"
          >
            {count === 0 ? t('crm.moveLeads.pickHint') : counted}
          </Text>
          <DuncitButton
            label={t('crm.moveLeads.submit', { count })}
            onPress={form.submit}
            disabled={count === 0 || tooMany}
            testID="move-submit"
          />
        </XStack>
      </ActionBar>
      {pending ? (
        <ConfirmDialog
          open
          title={t('crm.moveLeads.confirmTitle', { count })}
          message={t('crm.moveLeads.confirmBody', {
            vars: {
              from: t(CRM_MOVE_LEAD_TYPE_KEY[pending.from]),
              to: t(CRM_MOVE_LEAD_TYPE_KEY[pending.to]),
            },
          })}
          confirmLabel={t('crm.moveLeads.confirm')}
          cancelLabel={t('shell.common.cancel')}
          busy={moves.busy}
          error={moves.error}
          onConfirm={() => fireAndForget(move(pending), logs.crmApp, SCOPE, 'move')}
          onCancel={moves.cancel}
          testID="move-dialog"
        />
      ) : null}
    </YStack>
  );
}
