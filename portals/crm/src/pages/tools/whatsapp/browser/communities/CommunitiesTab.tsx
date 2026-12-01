import { useCallback, useMemo, type RefObject } from 'react';
import { Stack, Typography } from '@mui/material';
import { useTranslation, type Translate } from '@duncit/shell';
import { DuncitTable, EM_DASH, type DuncitColumn } from '@duncit/table';
import { useWaTableFetch } from '../../../../../components/wa-shared/useWaTableFetch';
import type { WaAccount } from '../../../../../components/wa-shared/waAccounts.gql';
import { accountColumn } from '../accountColumn';
import { WA_COMMUNITIES, type CommunityRow, type WaRef } from '../browser.gql';

const getRowId = (row: CommunityRow) => row.id;

const buildColumns = (t: Translate, accounts: readonly WaAccount[]): DuncitColumn<CommunityRow>[] => [
  { field: 'name', headerName: t('crmWaGen.communities.colName'), type: 'text', flex: 1, minWidth: 240, valueGetter: (row) => row.name || EM_DASH },
  { field: 'groups_count', headerName: t('crmWaGen.communities.colGroups'), type: 'number', width: 140 },
  { field: 'members_count', headerName: t('crmWaGen.communities.colMembers'), type: 'number', width: 140 },
  accountColumn<CommunityRow>(t, accounts),
];

interface Props {
  /** The number of the account shown; '' for all of them. */
  account: string;
  accounts: readonly WaAccount[];
  onOpenCommunity: (community: WaRef) => void;
  refetchRef: RefObject<(() => void) | null>;
}

/** Every community; a row opens its groups. */
export default function CommunitiesTab({ account, accounts, onOpenCommunity, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const scope = useMemo(() => ({ account: account || null }), [account]);
  const fetchRows = useWaTableFetch<CommunityRow>(WA_COMMUNITIES, 'waCommunities', scope);
  const columns = useMemo(() => buildColumns(t, accounts), [t, accounts]);
  const openRow = useCallback((row: CommunityRow) => onOpenCommunity({ jid: row.community_jid, name: row.name }), [onOpenCommunity]);
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('crmWaGen.communities.hint')}
      </Typography>
      <DuncitTable<CommunityRow>
        tableId="crm-wa-communities"
        ariaLabel={t('crmWaGen.communities.table')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={openRow}
        refetchRef={refetchRef}
        searchPlaceholder={t('crmWaGen.communities.search')}
        emptyText={t('crmWaGen.communities.empty')}
      />
    </Stack>
  );
}
