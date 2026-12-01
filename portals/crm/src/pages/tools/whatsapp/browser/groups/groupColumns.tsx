import { CircularProgress, Tooltip } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitIconButton } from '@duncit/buttons';
import type { Translate } from '@duncit/shell';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import type { WaAccount } from '../../../../../components/wa-shared/waAccounts.gql';
import { accountColumn } from '../accountColumn';
import type { GroupRow } from '../browser.gql';

interface RefreshOptions {
  accounts: readonly WaAccount[];
  /** Reading members needs the linked number. */
  connected: boolean;
  /** The group whose members are being read. */
  busyJid: string | null;
  onRefresh: (group: GroupRow) => void;
}

type AiField = 'ai_city' | 'ai_area' | 'ai_topic' | 'ai_user_type';

const aiText = (field: AiField, headerName: string, sortable: boolean): DuncitColumn<GroupRow> => ({
  field,
  headerName,
  type: 'text',
  width: 150,
  sortable,
  valueGetter: (row) => row[field] || EM_DASH,
});

const yesNo = (t: Translate, field: 'is_announce' | 'is_admin', headerName: string): DuncitColumn<GroupRow> => ({
  field,
  headerName,
  type: 'boolean',
  sortable: false,
  width: 140,
  valueGetter: (row) => (row[field] ? t('crmWa.common.yes') : t('crmWa.common.no')),
});

/** The groups table's columns; the field names are the server's own sort and filter keys. */
export function buildGroupColumns(t: Translate, { accounts, connected, busyJid, onRefresh }: RefreshOptions): DuncitColumn<GroupRow>[] {
  return [
    { field: 'name', headerName: t('crmWaGen.groups.colName'), type: 'text', flex: 1, minWidth: 220, valueGetter: (row) => row.name || EM_DASH },
    {
      field: 'community_name',
      headerName: t('crmWaGen.groups.colCommunity'),
      type: 'text',
      minWidth: 180,
      valueGetter: (row) => row.community_name || EM_DASH,
    },
    accountColumn<GroupRow>(t, accounts),
    { field: 'members_count', headerName: t('crmWaGen.groups.colMembers'), type: 'number', width: 120 },
    { field: 'visible_members', headerName: t('crmWaGen.groups.colVisible'), type: 'number', width: 150 },
    aiText('ai_city', t('crmWaGen.groups.colCity'), true),
    aiText('ai_area', t('crmWaGen.groups.colArea'), false),
    aiText('ai_topic', t('crmWaGen.groups.colTopic'), true),
    aiText('ai_user_type', t('crmWaGen.groups.colType'), false),
    {
      field: 'ai_tags',
      headerName: t('crmWaGen.groups.colTags'),
      type: 'text',
      sortable: false,
      minWidth: 180,
      valueGetter: (row) => row.ai_tags.join(', ') || EM_DASH,
    },
    yesNo(t, 'is_announce', t('crmWaGen.groups.colAnnounce')),
    yesNo(t, 'is_admin', t('crmWaGen.groups.colAdmin')),
    dateColumn<GroupRow>({ field: 'group_created_at', headerName: t('crmWaGen.groups.colCreated'), hide: false }),
    dateColumn<GroupRow>({ field: 'synced_at', headerName: t('crmWaGen.groups.colSynced'), hide: false, width: 160, filterable: false }),
    {
      field: 'actions',
      headerKey: 'shell.common.actions',
      type: 'actions',
      width: 100,
      cellRenderer: (row) => {
        const label = t('crmWaGen.groups.refresh', { vars: { name: row.name } });
        return (
          <Tooltip title={connected ? label : t('crmWaGen.common.notConnected')}>
            <span>
              <DuncitIconButton size="small" aria-label={label} disabled={!connected || busyJid !== null} onClick={() => onRefresh(row)}>
                {busyJid === row.group_jid ? <CircularProgress size={18} /> : <RefreshIcon fontSize="small" />}
              </DuncitIconButton>
            </span>
          </Tooltip>
        );
      },
    },
  ];
}
