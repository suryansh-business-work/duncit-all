import { Chip } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { ClampedText } from '../SocialCells';
import { ACTION_LABEL } from '../manual-task-form';
import type { ManualTaskStatus, SocialManualTask } from './manualTasks.queries';

/** Each status's Localization key and colour, written out so the translation gate sees each key. */
const STATUS: Record<ManualTaskStatus, { label: string; color: 'warning' | 'success' | 'default' }> = {
  OPEN: { label: 'marketing.socialTasks.statusOpen', color: 'warning' },
  DONE: { label: 'marketing.socialTasks.statusDone', color: 'success' },
  SKIPPED: { label: 'marketing.socialTasks.statusSkipped', color: 'default' },
};

/** One row per task: what to do, on which account, its state, who wrote it and when. */
export function getManualTaskColumns(t: Translate): DuncitColumn<SocialManualTask>[] {
  const fixed = { sortable: false, filterable: false } as const;
  return [
    {
      field: 'action',
      headerName: t('marketing.socialTasks.colTask'),
      type: 'text',
      flex: 1,
      minWidth: 260,
      ...fixed,
      cellRenderer: (row) => <ClampedText text={[t(ACTION_LABEL[row.action]), row.highlight].filter(Boolean).join(' · ')} secondary={row.instructions} />,
      valueGetter: (row) => t(ACTION_LABEL[row.action]),
    },
    { field: 'account_name', headerName: t('marketing.socialTasks.colAccount'), type: 'text', width: 180, ...fixed },
    {
      field: 'status',
      headerName: t('marketing.socialTasks.colStatus'),
      type: 'text',
      width: 130,
      ...fixed,
      cellRenderer: (row) => <Chip size="small" color={STATUS[row.status].color} label={t(STATUS[row.status].label)} />,
      valueGetter: (row) => t(STATUS[row.status].label),
    },
    { field: 'created_by_name', headerName: t('marketing.socialTasks.colBy'), type: 'text', width: 160, ...fixed },
    dateColumn<SocialManualTask>({ field: 'created_at', headerName: t('marketing.socialTasks.colCreated'), hide: false, width: 170, filterable: false }),
  ];
}
