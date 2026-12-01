import { useMemo, type ReactNode } from 'react';
import { Tooltip, Typography } from '@mui/material';
import InsightsIcon from '@mui/icons-material/Insights';
import { DuncitIconButton } from '@duncit/buttons';
import { DuncitTable, actionsColumn, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { GoogleAnalyticsSite } from '@duncit/gql-types';
import { SITE_LABEL_KEYS, TAG_STATUS_COLORS, TAG_STATUS_KEYS, tagStatus, type TagStatus } from './google-analytics-copy';

/** A website row, with where its tag stands worked out once so it can sort and filter. */
type TagRow = GoogleAnalyticsSite & { status: TagStatus };

const getRowId = (row: TagRow) => row.site;

const renderMeasurementId = (row: TagRow) => (
  <Typography variant="body2" sx={{ fontFamily: 'monospace', py: 0.5 }}>
    {row.measurement_id}
  </Typography>
);

const renderUpdated = (row: TagRow) =>
  row.updated_at && (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {formatDateTime(row.updated_at)}
    </Typography>
  );

/** The status column's renderer, bound to the page's translator. */
function statusRenderer(t: ReturnType<typeof useTranslation>['t']) {
  return function renderStatus(row: TagRow) {
    return <StatusChip status={row.status} colorMap={TAG_STATUS_COLORS} label={t(TAG_STATUS_KEYS[row.status])} />;
  };
}

/** The row's own way into its insights, beside Edit and Delete. */
function insightsButton(label: string, onOpen: (row: GoogleAnalyticsSite) => void) {
  return function renderInsights(row: TagRow) {
    return (
      <Tooltip title={label}>
        <DuncitIconButton
          size="small"
          color="primary"
          aria-label={label}
          onClick={() => onOpen(row)}
          data-testid={`google-analytics-insights-${row.site.toLowerCase()}`}
        >
          <InsightsIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
    );
  };
}

interface Props {
  sites: readonly GoogleAnalyticsSite[];
  toolbarActions: ReactNode;
  /** Opens a website's insights — the row itself, and its button. */
  onOpen: (row: GoogleAnalyticsSite) => void;
  onEdit: (row: GoogleAnalyticsSite) => void;
  onDelete: (row: GoogleAnalyticsSite) => void;
}

/** Every Duncit website and its tag — six rows, paged in the browser. */
export default function GoogleAnalyticsTable({ sites, toolbarActions, onOpen, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows = useMemo<TagRow[]>(() => sites.map((row) => ({ ...row, status: tagStatus(row) })), [sites]);

  const columns = useMemo<DuncitColumn<TagRow>[]>(
    () => [
      {
        field: 'site',
        headerName: t('tech.googleAnalytics.colWebsite'),
        flex: 1.4,
        minWidth: 240,
        type: 'enum',
        options: sites.map((row) => ({ value: row.site, label: t(SITE_LABEL_KEYS[row.site]) })),
        cellRenderer: (row) => t(SITE_LABEL_KEYS[row.site]),
      },
      {
        field: 'measurement_id',
        headerName: t('tech.googleAnalytics.measurementId'),
        flex: 1,
        minWidth: 170,
        type: 'text',
        cellRenderer: renderMeasurementId,
      },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        width: 130,
        type: 'enum',
        options: (['LIVE', 'OFF', 'NOT_SET'] as const).map((status) => ({ value: status, label: t(TAG_STATUS_KEYS[status]) })),
        cellRenderer: statusRenderer(t),
      },
      {
        field: 'updated_at',
        headerName: t('tech.googleAnalytics.colUpdated'),
        width: 190,
        type: 'date',
        cellRenderer: renderUpdated,
      },
      actionsColumn<TagRow>({
        width: 150,
        renderExtra: insightsButton(t('analytics.googleAnalytics.viewInsights'), onOpen),
        onEdit,
        onDelete,
        delete: {
          disabled: (row) => !row.measurement_id,
          disabledTitle: () => t('tech.googleAnalytics.noTagToRemove'),
        },
      }),
    ],
    [onDelete, onEdit, onOpen, sites, t],
  );
  const searchOf = useMemo(
    () => (row: TagRow) => `${t(SITE_LABEL_KEYS[row.site])} ${row.measurement_id ?? ''}`,
    [t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, searchOf, columns]);

  return (
    <DuncitTable<TagRow>
      ariaLabel={t('shell.nav.googleAnalytics')}
      tableId="tech-google-analytics"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      toolbarActions={toolbarActions}
      emptyText={t('tech.googleAnalytics.empty')}
      searchPlaceholder={t('tech.googleAnalytics.searchPlaceholder')}
    />
  );
}
