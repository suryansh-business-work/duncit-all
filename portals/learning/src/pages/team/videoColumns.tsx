import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import FlagChips from '../../components/FlagChips';
import { formatMinutes, formatPercent, formatSpeed } from '../../lib/format';
import { portalName } from '../../lib/learning';
import type { LearningVideoReport } from '../../lib/types';

/** The per-video table of one person's report: what they covered, skipped and how fast, with the notes. */
export function videoColumns(t: Translate, formatWhen: (iso: string) => string): DuncitColumn<LearningVideoReport>[] {
  return [
    { field: 'title', headerName: t('learning.report.colVideo'), type: 'text', flex: 2, minWidth: 220, filterable: false },
    {
      field: 'portal',
      headerName: t('learning.report.colPortal'),
      type: 'text',
      width: 130,
      filterable: false,
      valueGetter: (row) => portalName(t, { portal: row.portal }),
    },
    { field: 'playlist', headerName: t('learning.report.colPlaylist'), type: 'text', flex: 1, minWidth: 160, filterable: false },
    {
      field: 'coverage_pct',
      headerName: t('learning.report.colCoverage'),
      type: 'number',
      width: 120,
      filterable: false,
      valueGetter: (row) => formatPercent(row.coverage_pct),
    },
    {
      field: 'completed',
      headerName: t('learning.report.colCompleted'),
      type: 'boolean',
      width: 120,
      filterable: false,
      valueGetter: (row) => (row.completed ? t('learning.report.yes') : t('learning.report.no')),
    },
    {
      field: 'watch_seconds',
      headerName: t('learning.report.colWatched'),
      type: 'number',
      width: 120,
      filterable: false,
      valueGetter: (row) => formatMinutes(row.watch_seconds / 60),
    },
    {
      field: 'skipped_seconds',
      headerName: t('learning.report.colSkipped'),
      type: 'number',
      width: 160,
      filterable: false,
      valueGetter: (row) => t('learning.report.skippedText', { count: row.skip_count, vars: { time: formatMinutes(row.skipped_seconds / 60) } }),
    },
    {
      field: 'avg_speed',
      headerName: t('learning.report.colSpeed'),
      type: 'number',
      width: 170,
      filterable: false,
      valueGetter: (row) => t('learning.report.speedText', { vars: { avg: formatSpeed(row.avg_speed), max: formatSpeed(row.max_speed) } }),
    },
    { field: 'sessions', headerName: t('learning.report.colSessions'), type: 'number', width: 110, filterable: false },
    {
      field: 'last_watched_at',
      headerName: t('learning.report.colLast'),
      type: 'text',
      flex: 1,
      minWidth: 160,
      filterable: false,
      valueGetter: (row) => (row.last_watched_at ? formatWhen(row.last_watched_at) : ''),
    },
    {
      field: 'flags',
      headerName: t('learning.report.colFlags'),
      type: 'text',
      flex: 1.5,
      minWidth: 220,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <FlagChips flags={row.flags} />,
    },
  ];
}
