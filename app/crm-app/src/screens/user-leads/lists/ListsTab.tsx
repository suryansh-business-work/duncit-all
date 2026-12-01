import { useState, type ReactElement } from 'react';
import { FlatList } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { fromWaFilter } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useLeadFacets } from '@/features/wa-leads/useLeadFacets';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import type { WaListRow } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaLists } from '@/features/wa/useWaLists';
import { CrmAppDeleteUserLeadListDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ListCard } from './ListCard';
import { ListFormDialog, type ListDraft } from './ListFormDialog';
import { SuggestListsSheet } from './SuggestListsSheet';

const KINDS = ['MANUAL', 'SMART', 'AI'] as const;
const SCOPE = 'crm-app/WaLeadLists';

/** A saved list as the dialog edits it. */
const asDraft = (list: WaListRow): ListDraft => ({
  id: list.id,
  name: list.name,
  description: list.description,
  kind: KINDS.find((kind) => kind === list.kind) ?? 'MANUAL',
  filter: list.filter ? fromWaFilter(list.filter) : null,
});

interface Props {
  top: ReactElement;
  /** The Leads section now shows the list. */
  onOpen: () => void;
  onSend: (list: WaListRow) => void;
}

/** Every lead list: made by hand, kept from a filter, or suggested by AI. */
export function ListsTab({ top, onOpen, onSend }: Readonly<Props>) {
  const { t } = useTranslation();
  const { lists, loading, error, refetch } = useWaLists();
  const { facets } = useLeadFacets();
  const openList = useLeadsView((s) => s.openList);
  const [draft, setDraft] = useState<ListDraft | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [deleting, setDeleting] = useState<WaListRow | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const removal = useWaAction('WaLeadLists');
  const reload = () => fireAndForget(refetch(), logs.crmApp, SCOPE, 'reload');

  const remove = (list: WaListRow) =>
    removal.run('delete', async () => {
      await gqlRequest(CrmAppDeleteUserLeadListDocument, { id: list.id });
      setDeleting(null);
      setStatus(t('crmWaLeads.lists.deleted', { vars: { name: list.name } }));
      reload();
    });
  const saved = (name: string) => {
    setStatus(t('crmWaLeads.lists.saved', { vars: { name } }));
    reload();
  };

  return (
    <YStack flex={1}>
      <FlatList
        style={{ flex: 1 }}
        data={lists}
        extraData={facets}
        keyExtractor={(list) => list.id}
        refreshing={false}
        onRefresh={reload}
        contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}
        testID="wa-lists"
        ListHeaderComponent={
          <YStack gap="$3">
            {top}
            <XStack gap="$2" flexWrap="wrap">
              <DuncitButton
                label={t('crmWaLeads.lists.add')}
                onPress={() => setDraft({ kind: 'MANUAL', filter: null })}
                size="sm"
                testID="wa-lists-add"
              />
              <DuncitButton
                label={t('crmWaLeads.lists.suggest')}
                onPress={() => setSuggesting(true)}
                variant="outline"
                size="sm"
                testID="wa-lists-suggest"
              />
            </XStack>
            {status ? <StatusBox tone="success" message={status} testID="wa-lists-status" /> : null}
          </YStack>
        }
        renderItem={({ item }) => (
          <ListCard
            list={item}
            facets={facets}
            onOpen={() => {
              openList(item.id);
              onOpen();
            }}
            onSend={() => onSend(item)}
            onEdit={() => setDraft(asDraft(item))}
            onDelete={() => {
              removal.clearError();
              setDeleting(item);
            }}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={loading}
            error={error}
            empty={t('crmWaLeads.lists.emptyTitle')}
            emptyHint={t('crmWaLeads.lists.emptyBody')}
            emptyIcon="playlist-add"
            onRetry={reload}
          />
        }
      />
      {draft ? (
        <ListFormDialog
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={(name) => {
            setDraft(null);
            saved(name);
          }}
        />
      ) : null}
      {suggesting ? (
        <SuggestListsSheet facets={facets} onClose={() => setSuggesting(false)} onSaved={saved} />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          open
          title={t('crmWaLeads.lists.deleteTitle', { vars: { name: deleting.name } })}
          message={t('crmWaLeads.lists.deleteBody')}
          confirmLabel={t('shell.common.delete')}
          cancelLabel={t('shell.common.cancel')}
          danger
          busy={removal.busy !== null}
          error={removal.error}
          onConfirm={() => fireAndForget(remove(deleting), logs.crmApp, SCOPE, 'delete')}
          onCancel={() => setDeleting(null)}
          testID="wa-list-delete"
        />
      ) : null}
    </YStack>
  );
}
