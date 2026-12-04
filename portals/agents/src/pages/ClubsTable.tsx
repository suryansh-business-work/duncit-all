import { useMemo } from 'react';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import type { OverviewRow } from '../queries';

const stateOf = (row: OverviewRow, t: Translate): string => {
  if (!row.enabled) return t('agents.clubWhatsapp.state.off');
  return row.paused ? t('agents.clubWhatsapp.state.paused') : t('agents.clubWhatsapp.state.on');
};

const columns = (t: Translate): DuncitColumn<OverviewRow>[] => [
  { field: 'club_name', headerName: t('agents.clubWhatsapp.col.club'), flex: 1, minWidth: 200, type: 'text', valueGetter: (row) => row.club_name || row.club_id },
  { field: 'enabled', headerName: t('agents.clubWhatsapp.col.state'), width: 120, type: 'text', valueGetter: (row) => stateOf(row, t) },
  { field: 'groups', headerName: t('agents.clubWhatsapp.col.groups'), width: 100, type: 'number' },
  { field: 'pending', headerName: t('agents.clubWhatsapp.col.pending'), width: 110, type: 'number' },
  { field: 'failed', headerName: t('agents.clubWhatsapp.col.failed'), width: 100, type: 'number' },
  { field: 'suppressed', headerName: t('agents.clubWhatsapp.col.suppressed'), width: 120, type: 'number' },
  { field: 'sent_24h', headerName: t('agents.clubWhatsapp.col.sent24h'), width: 120, type: 'number' },
  { field: 'failed_24h', headerName: t('agents.clubWhatsapp.col.failed24h'), width: 130, type: 'number' },
  { field: 'last_sent_at', headerName: t('agents.clubWhatsapp.col.lastSent'), width: 180, type: 'date', valueGetter: (row) => (row.last_sent_at ? formatDateTime(row.last_sent_at) : '') },
];

const getRowId = (row: OverviewRow) => row.club_id;
const searchOf = (row: OverviewRow) => `${row.club_name} ${row.club_slug}`;

/** One row per club that has set its WhatsApp automation up, clubs with failures first. */
export default function ClubsTable({ rows }: Readonly<{ rows: readonly OverviewRow[] }>) {
  const { t } = useTranslation();
  const cols = useMemo(() => columns(t), [t]);
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, cols), [rows, cols]);
  return (
    <DuncitTable<OverviewRow>
      key={rows.length}
      ariaLabel={t('agents.clubWhatsapp.clubsTitle')}
      tableId="agents-club-whatsapp"
      columns={cols}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('agents.clubWhatsapp.none')}
    />
  );
}
