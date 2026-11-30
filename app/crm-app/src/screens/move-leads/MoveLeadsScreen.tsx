import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_MOVE_LEAD_TYPE_KEY } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { ActionBar } from '@/components/mobile/ActionBar';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useLeadsToMove, useMoveLeads, type LeadToMove } from '@/features/lead-move/useMoveLeads';
import { MOVE_LEADS_LIMITS, MoveLeadsForm, useMoveLeadsForm } from '@/forms/move-leads';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MoveLeadRow } from './MoveLeadRow';
import { MoveLeadsResult } from './MoveLeadsResult';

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
  const reload = useRef<() => Promise<void>>(async () => undefined);
  const onMoved = useCallback(() => {
    // The result is at the top of the list; the Move button is under the thumb.
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    fireAndForget(reload.current(), logs.crmApp, 'crm-app/MoveLeads', 'reload');
  }, []);
  const moves = useMoveLeads(onMoved);
  const { ticked, toggle, clear, pending, result } = moves;
  const form = useMoveLeadsForm(moves.ask);
  const leads = useLeadsToMove(form.from, search);
  useEffect(() => {
    reload.current = leads.refresh;
  }, [leads.refresh]);
  // Ticks belong to the type they were made in.
  useEffect(() => clear(), [form.from, clear]);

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
            <Card title={t('crm.moveLeads.subtitle')}>
              <Text color="$muted">{t('crm.moveLeads.introSummary')}</Text>
              <MoveLeadsForm control={form.control} from={form.from} />
            </Card>
            <Text fontSize="$6" fontWeight="800" role="heading">
              {t('crm.moveLeads.tableLabel')}
            </Text>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder={t('crm.moveLeads.search')}
              testID="move-search"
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
          onConfirm={moves.confirm}
          onCancel={moves.cancel}
          testID="move-dialog"
        />
      ) : null}
    </YStack>
  );
}
