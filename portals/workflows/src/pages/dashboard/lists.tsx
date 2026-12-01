import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { List, ListItem, ListItemButton, ListItemText, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { formatDuration, formatRate } from '../../lib/format';
import { RUN_STATUS_COLORS, RUN_STATUS_KEYS } from '../../lib/labels';
import type { Approval, Dashboard, FailureCause, RunRow, Schedule } from '../../lib/types';

interface Row {
  key: string;
  primary: string;
  secondary: string;
  to: string;
  end?: ReactNode;
}

/** Rows that lead somewhere, or one line saying there are none. */
function LinkList({ rows, empty }: Readonly<{ rows: readonly Row[]; empty: string }>) {
  if (!rows.length) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {empty}
      </Typography>
    );
  }
  return (
    <List dense disablePadding>
      {rows.map((row) => (
        <ListItem key={row.key} disablePadding secondaryAction={row.end}>
          <ListItemButton component={RouterLink} to={row.to}>
            <ListItemText primary={row.primary} secondary={row.secondary} slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }} />
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  );
}

export function RunningList({ rows }: Readonly<{ rows: readonly RunRow[] }>) {
  const { t } = useTranslation();
  return (
    <LinkList
      empty={t('workflows.dashboard.nothingRunning')}
      rows={rows.map((run) => ({
        key: run.id,
        primary: run.workflow_name,
        secondary: formatDuration(run.active_ms, t),
        to: `/runs/${run.id}`,
        end: <StatusChip status={run.status} colorMap={RUN_STATUS_COLORS} label={t(RUN_STATUS_KEYS[run.status])} />,
      }))}
    />
  );
}

export function ApprovalsList({ rows }: Readonly<{ rows: readonly Approval[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return <LinkList empty={t('workflows.dashboard.noApprovals')} rows={rows.map((row) => ({ key: row.id, primary: row.title, secondary: `${row.workflow_name}, ${formatDateTime(new Date(row.created_at))}`, to: '/approvals' }))} />;
}

export function UpcomingList({ rows }: Readonly<{ rows: readonly Schedule[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <LinkList
      empty={t('workflows.dashboard.noUpcoming')}
      rows={rows.map((row) => ({ key: row.id, primary: row.workflow_name, secondary: [row.next_run_at ? formatDateTime(new Date(row.next_run_at)) : '', row.name].filter(Boolean).join(', '), to: `/workflows/${row.workflow_id}` }))}
    />
  );
}

export function TopList({ rows }: Readonly<{ rows: Dashboard['top_workflows'] }>) {
  const { t } = useTranslation();
  return (
    <LinkList
      empty={t('workflows.dashboard.noRuns')}
      rows={rows.map((row) => ({
        key: row.workflow_id,
        primary: row.name,
        secondary: [t('workflows.dashboard.timesCount', { vars: { count: row.runs } }), t('workflows.dashboard.failedCount', { vars: { count: row.failed } })].join(', '),
        to: `/workflows/${row.workflow_id}`,
        end: <Typography variant="body2">{formatRate(row.success_rate, t)}</Typography>,
      }))}
    />
  );
}

export function FailuresList({ rows }: Readonly<{ rows: readonly FailureCause[] }>) {
  const { t } = useTranslation();
  return <LinkList empty={t('workflows.dashboard.noFailures')} rows={rows.map((row) => ({ key: row.code, primary: row.message || row.code, secondary: t('workflows.dashboard.timesCount', { vars: { count: row.count } }), to: '/runs' }))} />;
}
