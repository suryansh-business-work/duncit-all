import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { accountNames } from '@/features/wa/accounts';
import type { WaAccount, WaRef } from '@/features/wa/types';
import { useAiTagging } from '@/features/wa/useAiTagging';
import { useWaAction } from '@/features/wa/useWaAction';
import { groupColumns } from '@/features/whatsapp-generator/columns';
import type { GroupRowData } from '@/features/whatsapp-generator/types';
import { useGroups } from '@/features/whatsapp-generator/useGroups';
import { CrmAppWhatsappSyncMembersDocument } from '@/graphql/whatsappGenerator';
import { useReloadRef, type ReloadRef } from '@/hooks/useReloadRef';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { WaAiTaggingBar } from '@/screens/wa/WaAiTaggingBar';
import { WaListControls } from '@/screens/wa/WaListControls';
import { gqlRequest } from '@/services/graphql.client';
import { BrowserList } from './BrowserList';
import { GroupRow } from './GroupRow';

const SCOPE = 'crm-app/WhatsAppGroups';

interface Props {
  /** The number of the account shown; '' for all of them. */
  account: string;
  accounts: readonly WaAccount[];
  community: WaRef | null;
  onClearCommunity: () => void;
  onOpenGroup: (group: WaRef) => void;
  top: ReactElement;
  reloadRef: ReloadRef;
}

/** Every group the linked accounts are in. A row opens its people; AI reads the names for place and kind. */
export function GroupsTab({
  account,
  accounts,
  community,
  onClearCommunity,
  onOpenGroup,
  top,
  reloadRef,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const groups = useGroups(community?.jid ?? null, account);
  const { list } = groups;
  const columns = useMemo(() => groupColumns(t, accounts), [t, accounts]);
  const { run, busy, error, clearError } = useWaAction('WhatsAppGroups');
  const [status, setStatus] = useState<string | null>(null);
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, SCOPE, 'reload'),
    [refresh],
  );
  useReloadRef(reloadRef, reload);
  const tagging = useAiTagging(reload);
  const connected = accounts.some((item) => item.status === 'CONNECTED');

  const refreshMembers = (group: GroupRowData) =>
    run(group.group_jid, async () => {
      setStatus(null);
      const { waSyncGroupMembers: count } = await gqlRequest(CrmAppWhatsappSyncMembersDocument, {
        group_jid: group.group_jid,
      });
      setStatus(t('crmWaGen.groups.refreshed', { count }));
      reload();
    });

  const tools = (
    <YStack gap="$2">
      <Text color="$muted" fontSize="$2">
        {t('crmWaGen.groups.hint')}
      </Text>
      {community ? (
        <YStack alignItems="flex-start">
          <SelectChip
            label={t('crmWaGen.groups.inCommunity', { vars: { name: community.name } })}
            accessibilityLabel={`${t('crmWaGen.groups.inCommunity', { vars: { name: community.name } })}. ${t('shell.common.clear')}`}
            selected
            onPress={onClearCommunity}
            testID="wa-community-chip"
          />
        </YStack>
      ) : null}
      <DuncitButton
        label={t('crmWaGen.groups.tagAi')}
        onPress={() =>
          fireAndForget(tagging.start({ mode: 'GROUPS' }), logs.crmApp, SCOPE, 'tagGroups')
        }
        variant="outline"
        size="sm"
        loading={tagging.busy}
        disabled={tagging.running}
        testID="wa-groups-tag"
      />
      <WaAiTaggingBar tagging={tagging} />
      {error ? (
        <TabAlert tone="danger" onClose={clearError} testID="wa-groups-error">
          {error}
        </TabAlert>
      ) : null}
      {status ? <StatusBox tone="success" message={status} testID="wa-groups-status" /> : null}
    </YStack>
  );

  return (
    <BrowserList
      list={list}
      controls={
        <WaListControls
          id="crm-wa-groups"
          label={t('crmWaGen.groups.table')}
          columns={columns}
          state={groups}
          searchPlaceholder={t('crmWaGen.groups.search')}
          testID="wa-groups"
        />
      }
      empty={t('crmWaGen.groups.empty')}
      top={top}
      tools={tools}
      extraData={busy}
      renderRow={(row) => (
        <GroupRow
          row={row}
          accounts={accountNames(row.accounts, accounts)}
          canRefresh={connected && busy === null}
          refreshing={busy === row.group_jid}
          onOpen={() => onOpenGroup({ jid: row.group_jid, name: row.name })}
          onRefresh={() => fireAndForget(refreshMembers(row), logs.crmApp, SCOPE, 'refreshMembers')}
        />
      )}
    />
  );
}
