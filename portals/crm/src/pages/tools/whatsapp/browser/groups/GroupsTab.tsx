import { useCallback, useMemo, useState, type RefObject } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Chip, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { MutationWaSyncGroupMembersArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable } from '@duncit/table';
import WaAiTaggingBar from '../../../../../components/wa-shared/WaAiTagging';
import { useAiTagging } from '../../../../../components/wa-shared/WaAiTagging/useAiTagging';
import { useWaAction } from '../../../../../components/wa-shared/useWaAction';
import { useWaTableFetch } from '../../../../../components/wa-shared/useWaTableFetch';
import type { WaAccount } from '../../../../../components/wa-shared/waAccounts.gql';
import { WA_GROUPS, WA_SYNC_GROUP_MEMBERS, type GroupRow, type WaRef } from '../browser.gql';
import { buildGroupColumns } from './groupColumns';

const getRowId = (row: GroupRow) => row.id;

interface Props {
  /** The number of the account shown; '' for all of them. */
  account: string;
  accounts: readonly WaAccount[];
  community: WaRef | null;
  onClearCommunity: () => void;
  onOpenGroup: (group: WaRef) => void;
  connected: boolean;
  refetchRef: RefObject<(() => void) | null>;
}

/** Every group the linked accounts are in. A row opens its people; AI reads the names for place and kind. */
export default function GroupsTab({ account, accounts, community, onClearCommunity, onOpenGroup, connected, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busyJid, setBusyJid] = useState<string | null>(null);
  const { run, error, clearError } = useWaAction('GroupsTab');
  const [syncMembers] = useMutation<{ waSyncGroupMembers: number }, MutationWaSyncGroupMembersArgs>(WA_SYNC_GROUP_MEMBERS);
  const reload = useCallback(() => refetchRef.current?.(), [refetchRef]);
  const tagging = useAiTagging(reload);
  const scope = useMemo(() => ({ community_jid: community?.jid ?? null, account: account || null }), [community, account]);
  const fetchRows = useWaTableFetch<GroupRow>(WA_GROUPS, 'waGroups', scope);

  const refreshMembers = useCallback(
    async (group: GroupRow) => {
      setBusyJid(group.group_jid);
      await run('syncMembers', async () => {
        const { data } = await syncMembers({ variables: { group_jid: group.group_jid } });
        notify(t('crmWaGen.groups.refreshed', { count: data?.waSyncGroupMembers ?? 0 }), 'success');
        reload();
      });
      setBusyJid(null);
    },
    [run, syncMembers, t, reload],
  );
  const columns = useMemo(
    () =>
      buildGroupColumns(t, {
        accounts,
        connected,
        busyJid,
        onRefresh: (group) => fireAndForget(refreshMembers(group), logs.portal.crm, 'GroupsTab', 'refreshMembers'),
      }),
    [t, accounts, connected, busyJid, refreshMembers],
  );
  const openRow = useCallback((row: GroupRow) => onOpenGroup({ jid: row.group_jid, name: row.name }), [onOpenGroup]);

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crmWaGen.groups.hint')}
        </Typography>
        {community ? <Chip label={t('crmWaGen.groups.inCommunity', { vars: { name: community.name } })} onDelete={onClearCommunity} /> : null}
      </Stack>
      <WaAiTaggingBar tagging={tagging} />
      {error ? (
        <Alert severity="error" onClose={clearError}>
          {error}
        </Alert>
      ) : null}
      <DuncitTable<GroupRow>
        tableId="crm-wa-groups"
        ariaLabel={t('crmWaGen.groups.table')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={openRow}
        refetchRef={refetchRef}
        searchPlaceholder={t('crmWaGen.groups.search')}
        emptyText={t('crmWaGen.groups.empty')}
        toolbarActions={
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<AutoAwesomeIcon />}
            loading={tagging.saving}
            disabled={tagging.running}
            onClick={() => fireAndForget(tagging.start({ mode: 'GROUPS' }), logs.portal.crm, 'GroupsTab', 'tagGroups')}
          >
            {t('crmWaGen.groups.tagAi')}
          </DuncitButton>
        }
      />
    </Stack>
  );
}
