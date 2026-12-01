import { tableFirstSortDir, type TableColumnType } from '@duncit/utils';

import type { TableSortDir } from '@/generated/graphql/graphql';
import { displayDay } from '@/features/leads-list/listColumns';
import type { ListColumn } from '@/features/list-tools';
import type { Translate } from '@/i18n/fallback';
import type { LeadToMove } from './useMoveLeads';

export interface MoveSort {
  field: string;
  dir: TableSortDir;
}

interface MoveColumn {
  field: string;
  labelKey: string;
  type: TableColumnType;
}

/** The portal table's columns, each one sortable on the server. */
export const MOVE_COLUMNS: readonly MoveColumn[] = [
  { field: 'name', labelKey: 'crm.moveLeads.colName', type: 'text' },
  { field: 'city', labelKey: 'crm.moveLeads.colCity', type: 'text' },
  { field: 'lead_status', labelKey: 'crm.moveLeads.colStatus', type: 'text' },
  { field: 'assigned_to', labelKey: 'crm.moveLeads.colOwner', type: 'text' },
  { field: 'quality_score', labelKey: 'crm.moveLeads.colScore', type: 'number' },
  { field: 'created_at', labelKey: 'crm.moveLeads.colCreated', type: 'date' },
];

export const NEWEST_FIRST: MoveSort = { field: 'created_at', dir: 'desc' };

/** Picking a column sorts by it, its usual way round first; the one in use turns around. */
export function nextMoveSort(current: MoveSort, column: MoveColumn): MoveSort {
  if (current.field === column.field)
    return { field: column.field, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { field: column.field, dir: tableFirstSortDir(column.type) };
}

/** "Baner, Pune" — area and city as the portal's one column reads. */
export const movePlace = (row: LeadToMove): string =>
  [row.area, row.city].filter(Boolean).join(', ');

/** The rounded score; '' until the lead is scored. */
export const moveScore = (row: LeadToMove): string =>
  typeof row.quality_score === 'number' ? String(Math.round(row.quality_score)) : '';

/** What a downloaded file holds: the portal table's columns. */
export function moveListColumns(t: Translate): ListColumn<LeadToMove>[] {
  const dash = t('crmApp.common.dash');
  return [
    { header: t('crm.moveLeads.colName'), value: (row) => row.name },
    { header: t('crm.moveLeads.colCity'), value: (row) => movePlace(row) || dash },
    { header: t('crm.moveLeads.colStatus'), value: (row) => row.lead_status },
    {
      header: t('crm.moveLeads.colOwner'),
      value: (row) => row.assigned_to || t('crm.moveLeads.unassigned'),
    },
    { header: t('crm.moveLeads.colScore'), value: (row) => moveScore(row) || dash },
    { header: t('crm.moveLeads.colCreated'), value: (row) => displayDay(row.created_at) || dash },
  ];
}
