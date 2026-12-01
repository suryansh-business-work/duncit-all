import { Avatar, Link, Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SyncIcon from '@mui/icons-material/Sync';
import { dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { ScoreChip } from '../bits';
import { optionsOf, STATUS_COLORS, STATUS_LABEL } from '../copy';
import { competitorPath } from '../paths';
import { COMPETITOR_STATUSES, type Business, type CompetitorRow, type CompetitorStatus } from '../types';

export interface CompetitorActions {
  open: (row: CompetitorRow) => void;
  sync: (row: CompetitorRow) => void;
  setStatus: (row: CompetitorRow, status: CompetitorStatus) => void;
  remove: (row: CompetitorRow) => void;
}

interface Context {
  t: Translate;
  formatDateTime: (date: Date) => string;
  businesses: readonly Business[];
  /** Deleting is a manager's. */
  canManage: boolean;
  actions: CompetitorActions;
}

/** The name with its picture; the picture is decoration, the name is the link. */
function NameCell({ row }: Readonly<{ row: CompetitorRow }>) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%' }}>
      <Avatar src={row.logo_url || undefined} alt="" sx={{ width: 28, height: 28 }}>
        {row.name.charAt(0)}
      </Avatar>
      <Link component={RouterLink} to={competitorPath(row.id)} onClick={(event) => event.stopPropagation()}>
        {row.name}
      </Link>
    </Stack>
  );
}

function menuItems(row: CompetitorRow, { t, canManage, actions }: Context): RowMenuItem[] {
  const active = row.status === 'ACTIVE';
  const items: RowMenuItem[] = [
    { key: 'sync', label: t(row.syncing ? 'marketing.competitors.syncing' : 'marketing.competitors.syncNow'), icon: <SyncIcon fontSize="small" />, disabled: row.syncing, onClick: () => actions.sync(row) },
    active
      ? { key: 'pause', label: t('marketing.competitors.list.pause'), icon: <PauseIcon fontSize="small" />, onClick: () => actions.setStatus(row, 'PAUSED') }
      : { key: 'resume', label: t('marketing.competitors.list.resume'), icon: <PlayArrowIcon fontSize="small" />, onClick: () => actions.setStatus(row, 'ACTIVE') },
  ];
  if (row.status !== 'ARCHIVED') items.push({ key: 'archive', label: t('marketing.competitors.list.archive'), icon: <ArchiveOutlinedIcon fontSize="small" />, onClick: () => actions.setStatus(row, 'ARCHIVED') });
  if (canManage) items.push({ key: 'delete', label: t('marketing.competitors.delete'), icon: <DeleteOutlineIcon fontSize="small" />, destructive: true, onClick: () => actions.remove(row) });
  return items;
}

/** The tracked competitors, with their latest score and how their accounts are doing. */
export function getCompetitorColumns(context: Context): DuncitColumn<CompetitorRow>[] {
  const { t, formatDateTime, businesses } = context;
  const namesOf = (row: CompetitorRow) => businesses.filter(({ id }) => row.business_ids.includes(id)).map(({ name }) => name).join(', ');
  const accounts = (row: CompetitorRow) =>
    row.failing_sources > 0 ? t('marketing.competitors.list.accountsFailing', { vars: { count: String(row.source_count), failing: String(row.failing_sources) } }) : String(row.source_count);
  return [
    { field: 'name', headerName: t('marketing.competitors.name'), type: 'text', flex: 1, minWidth: 200, filterable: false, valueGetter: (row) => row.name, cellRenderer: (row) => <NameCell row={row} /> },
    { field: 'last_score', headerName: t('marketing.competitors.score'), type: 'number', width: 140, valueGetter: (row) => row.last_score, cellRenderer: (row) => <ScoreChip score={row.last_score} /> },
    { field: 'businesses', headerName: t('marketing.competitors.businesses'), type: 'text', width: 200, sortable: false, filterable: false, valueGetter: namesOf },
    { field: 'city', headerName: t('marketing.competitors.city'), type: 'text', width: 140, sortable: false, valueGetter: (row) => row.city },
    { field: 'source_count', headerName: t('marketing.competitors.accounts'), type: 'number', width: 200, valueGetter: (row) => row.source_count, cellRenderer: accounts },
    {
      field: 'status',
      headerName: t('marketing.competitors.statusTitle'),
      type: 'enum',
      options: optionsOf(COMPETITOR_STATUSES, STATUS_LABEL, t),
      width: 130,
      valueGetter: (row) => t(STATUS_LABEL[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[row.status])} />,
    },
    dateColumn<CompetitorRow>({ field: 'last_synced_at', headerName: t('marketing.competitors.lastReadTitle'), hide: false, width: 180, formatDate: formatDateTime }),
    dateColumn<CompetitorRow>({ field: 'created_at', headerName: t('marketing.competitors.added'), formatDate: formatDateTime }),
    rowMenuColumn<CompetitorRow>({ ariaLabel: (row) => t('marketing.competitors.optionsFor', { vars: { name: row.name } }), items: (row) => menuItems(row, context) }),
  ];
}
