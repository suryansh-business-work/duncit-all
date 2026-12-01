import { useCallback, useState } from 'react';
import { Text, YStack } from 'tamagui';
import type { CrmTone } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FilterChips } from '@/components/mobile/FilterChips';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { CrmAppTableChangeLogsDocument } from '@/graphql/listTools';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { FactRow } from '@/screens/wa/FactRow';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { gqlRequest } from '@/services/graphql.client';
import type { ListTable } from './listSource';

type ChangeAction = 'CREATE' | 'UPDATE' | 'DELETE';

interface ChangeRow {
  id: string;
  doc_id: string;
  action: string;
  field: string;
  old_value: string;
  new_value: string;
  actor_name: string;
  actor_email: string;
  created_at: string;
}

const ALL_ACTIONS = 'all';
const ACTIONS: readonly ChangeAction[] = ['CREATE', 'UPDATE', 'DELETE'];

/** Literal keys per action, so the localization gate sees each one. */
const ACTION_KEYS: Record<ChangeAction, string> = {
  CREATE: 'shell.table.changeLogCreated',
  UPDATE: 'shell.table.changeLogUpdated',
  DELETE: 'shell.table.changeLogDeleted',
};

const ACTION_TONES: Record<ChangeAction, CrmTone> = {
  CREATE: 'success',
  UPDATE: 'info',
  DELETE: 'error',
};

const isAction = (value: string): value is ChangeAction =>
  (ACTIONS as readonly string[]).includes(value);

/** One field of one row, changed once: what, from, to, who and when. */
function ChangeCard({ change }: Readonly<{ change: ChangeRow }>) {
  const { t } = useTranslation();
  const dash = t('crmApp.common.dash');
  return (
    <YStack {...SURFACE} gap="$1" testID={`change-${change.id}`}>
      {isAction(change.action) ? (
        <YStack alignItems="flex-start">
          <ToneChip label={t(ACTION_KEYS[change.action])} tone={ACTION_TONES[change.action]} />
        </YStack>
      ) : null}
      <FactRow label={t('shell.table.changeLogWhen')} value={displayDateTime(change.created_at)} />
      <FactRow
        label={t('shell.table.changeLogWho')}
        value={change.actor_name || change.actor_email || dash}
      />
      <FactRow label={t('shell.table.changeLogRecord')} value={change.doc_id} />
      <FactRow label={t('shell.table.changeLogField')} value={change.field || dash} />
      <FactRow label={t('shell.table.changeLogOld')} value={change.old_value || dash} />
      <FactRow label={t('shell.table.changeLogNew')} value={change.new_value || dash} />
    </YStack>
  );
}

interface Props {
  label: string;
  table: ListTable;
  onClose: () => void;
}

/** Every change a person made to the rows this view shows: who, what and when, newest first. */
export function ChangeLogSheet({ label, table, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<ChangeAction | typeof ALL_ACTIONS>(ALL_ACTIONS);
  const { name } = table;
  const variables = JSON.stringify(table.variables);
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { tableChangeLogs } = await gqlRequest(CrmAppTableChangeLogsDocument, {
        table: name,
        variables,
        query: {
          search: search.trim() || null,
          page,
          page_size: pageSize,
          sort_by: 'created_at',
          sort_dir: 'desc',
          filters: action === ALL_ACTIONS ? [] : [{ field: 'action', op: 'in', values: [action] }],
        },
      });
      return { rows: tableChangeLogs.rows, total: tableChangeLogs.total };
    },
    [name, variables, search, action],
  );
  const changes = usePagedSearch<ChangeRow>(fetchPage, {
    fallbackError: t('shell.table.changeLogsLoadFailed'),
    scope: 'crm-app/ChangeLog',
  });

  return (
    <TabSheet
      open
      title={t('shell.table.changeLogsTitle', { vars: { table: label } })}
      onClose={onClose}
      testID="change-log-sheet"
    >
      <Text color="$muted">{t('shell.table.changeLogsIntro')}</Text>
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t('shell.table.search')}
        testID="change-log-search"
      />
      <FilterChips
        label={t('shell.table.changeLogAction')}
        options={[
          { key: ALL_ACTIONS, label: t('crmApp.listTools.allActions') },
          ...ACTIONS.map((key) => ({ key, label: t(ACTION_KEYS[key]) })),
        ]}
        value={action}
        onChange={setAction}
        testID="change-log-action"
      />
      {changes.rows.length === 0 ? (
        <StateView
          loading={changes.loading}
          error={changes.error}
          empty={t('shell.table.changeLogsEmpty')}
          emptyIcon="history"
          onRetry={changes.refresh}
        />
      ) : null}
      {changes.rows.map((change) => (
        <ChangeCard key={change.id} change={change} />
      ))}
      {changes.hasMore && changes.rows.length > 0 ? (
        <DuncitButton
          label={t('campaignHistory.loadMore')}
          onPress={changes.loadMore}
          variant="outline"
          loading={changes.loading}
          fullWidth
          testID="change-log-more"
        />
      ) : null}
    </TabSheet>
  );
}
