import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { DuncitTable, tableQueryToGql, type DuncitColumn, type TableQueryState, type Translate } from '@duncit/table';
import CreateGroupDialog from './CreateGroupDialog';
import GroupDrawer from './GroupDrawer';
import { WA_GROUP_ACCOUNTS, WA_GROUPS, type GroupRow } from './queries';

const columns = (t: Translate): DuncitColumn<GroupRow>[] => [
  { field: 'name', headerName: t('marketing.waHub.col.group'), flex: 1, minWidth: 220, type: 'text', valueGetter: (row) => row.name || row.group_jid },
  { field: 'community_name', headerName: t('marketing.waHub.col.channel'), width: 200, type: 'text', sortable: false },
  { field: 'members_count', headerName: t('marketing.waHub.members'), width: 120, type: 'number' },
  { field: 'is_announce', headerName: t('marketing.waHub.adminOnly'), width: 150, type: 'boolean', sortable: false, valueGetter: (row) => (row.is_announce ? t('marketing.waHub.yes') : '') },
];

const getRowId = (row: GroupRow) => row.id;

/** The groups a linked number is in, and everything that can be done to one; a new group from that number. */
export default function GroupsPanel() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const { data } = useQuery(WA_GROUP_ACCOUNTS, { fetchPolicy: 'cache-and-network' });
  const connected = (data?.waAccounts ?? []).filter((account) => account.status === 'CONNECTED' && account.phone);
  const [picked, setPicked] = useState('');
  const account = connected.find((entry) => entry.id === picked) ?? connected[0];
  const [open, setOpen] = useState<GroupRow | null>(null);
  const [creating, setCreating] = useState(false);
  const cols = useMemo(() => columns(t), [t]);
  const phone = account?.phone ?? '';

  // The WhatsApp lists page as { items, total } over one WaPageInput, scoped to the number picked.
  const fetchRows = useCallback(
    async (q: TableQueryState) => {
      const result = await client.query<{ waGroups: { items: GroupRow[]; total: number } }>({ query: WA_GROUPS, variables: { input: { ...tableQueryToGql(q).query, account: phone } }, fetchPolicy: 'network-only' });
      const page = result.data?.waGroups;
      return { rows: page?.items ?? [], total: page?.total ?? 0 };
    },
    [client, phone],
  );

  return (
    <SectionCard title={t('marketing.waHub.groupsTitle')}>
      <Stack spacing={2} data-testid="wa-hub-groups">
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.waHub.groupsHint')}
        </Typography>
        {!account && <Alert severity="warning">{t('marketing.waHub.noAccount')}</Alert>}
        {account && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
            <TextField select size="small" label={t('marketing.waHub.account')} value={account.id} onChange={(event) => setPicked(event.target.value)} sx={{ minWidth: 240 }}>
              {connected.map((entry) => (
                <MenuItem key={entry.id} value={entry.id}>
                  {[entry.name, `+${entry.phone}`].filter(Boolean).join(' · ')}
                </MenuItem>
              ))}
            </TextField>
            <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)} data-testid="wa-hub-new-group">
              {t('marketing.waHub.createGroup')}
            </DuncitButton>
          </Stack>
        )}
        {account && (
          <DuncitTable<GroupRow>
            key={account.id}
            ariaLabel={t('marketing.waHub.groupsTitle')}
            tableId="wa-hub-groups"
            columns={cols}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={setOpen}
            refetchRef={refetchRef}
            emptyText={t('marketing.waHub.none')}
            searchPlaceholder={t('marketing.waHub.search')}
          />
        )}
      </Stack>
      {account && open && <GroupDrawer key={open.id} group={open} accountKey={account.id} onClose={() => setOpen(null)} />}
      {account && creating && <CreateGroupDialog accountKey={account.id} onClose={() => setCreating(false)} onCreated={() => refetchRef.current?.()} />}
    </SectionCard>
  );
}
