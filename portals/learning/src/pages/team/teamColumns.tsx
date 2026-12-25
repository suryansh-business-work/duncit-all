import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import FlagChips from '../../components/FlagChips';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount, formatHours } from '../../lib/format';
import { roleName } from '../../lib/learning';
import type { LearningTeamRow } from '../../lib/types';

/**
 * The team list's columns: the name (kept in view on wide screens), then the
 * progress. The server answers search and paging only, so no column sorts or
 * filters; each says what it shows in the reader's words.
 */
export function teamColumns(t: Translate, formatWhen: (iso: string) => string, pin = false): DuncitColumn<LearningTeamRow>[] {
  return [
    { field: 'name', headerName: t('learning.team.colName'), type: 'text', flex: 1.2, minWidth: 180, sortable: false, filterable: false, pinned: pin ? 'left' : undefined },
    {
      field: 'percent_complete',
      headerName: t('learning.team.colProgress'),
      type: 'number',
      flex: 1.2,
      minWidth: 200,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => (
        <LabeledProgress
          value={row.percent_complete}
          label={t('learning.team.progressLabel', { vars: { name: row.name, done: row.videos_completed, total: row.videos_total } })}
          text={t('learning.team.progressText', { vars: { done: formatCount(row.videos_completed), total: formatCount(row.videos_total) } })}
        />
      ),
    },
    {
      field: 'roles',
      headerName: t('learning.team.colRoles'),
      type: 'text',
      flex: 1,
      minWidth: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.roles.map(roleName).join(', '),
    },
    {
      field: 'hours_watched',
      headerName: t('learning.team.colHours'),
      type: 'number',
      width: 110,
      sortable: false,
      filterable: false,
      valueGetter: (row) => formatHours(row.hours_watched),
    },
    { field: 'active_days', headerName: t('learning.team.colActiveDays'), type: 'number', width: 120, sortable: false, filterable: false },
    { field: 'streak_days', headerName: t('learning.team.colStreak'), type: 'number', width: 120, sortable: false, filterable: false },
    {
      field: 'last_active_at',
      headerName: t('learning.team.colLastActive'),
      type: 'text',
      flex: 1,
      minWidth: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => (row.last_active_at ? formatWhen(row.last_active_at) : t('learning.team.neverActive')),
    },
    {
      field: 'flags',
      headerName: t('learning.team.colFlags'),
      type: 'text',
      flex: 1.5,
      minWidth: 220,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <FlagChips flags={row.flags} />,
    },
  ];
}
