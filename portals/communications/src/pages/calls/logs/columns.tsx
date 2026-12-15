import { useMemo } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { CRM_MOVE_LEAD_TYPE_KEY, crmCallStatusView, crmFormatDuration, crmToCallStatus } from '@duncit/utils';
import CallStatusChip from '../CallStatusChip';
import {
  costText,
  directionLabel,
  directionOptions,
  leadTypeOptions,
  modeLabel,
  modeOptions,
  orDash,
  providerLabel,
  purposeLabel,
  purposeOptions,
  statusOptions,
} from '../labels';
import type { CallLogRow } from '../queries';

const renderContact = (row: CallLogRow) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="body2" noWrap title={row.contact_name || row.contact_value}>
      {row.contact_name || row.contact_value}
    </Typography>
    {row.contact_name ? (
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
        {row.contact_value}
      </Typography>
    ) : null}
  </Box>
);

const renderStatus = (row: CallLogRow) => <CallStatusChip status={row.status} />;

/**
 * The All Calls columns. Sorting and filtering follow what crmCallLogsTable
 * can answer: carrier is the tab strip above, cost sorts but does not filter,
 * direction and an incoming call's number purpose filter but do not sort.
 */
export function useCallLogColumns(): DuncitColumn<CallLogRow>[] {
  const { t } = useTranslation();
  return useMemo<DuncitColumn<CallLogRow>[]>(
    () => [
      dateColumn<CallLogRow>({
        field: 'created_at',
        headerName: t('tech.calls.colWhen'),
        hide: false,
        width: 175,
        formatDate: formatDateTime,
      }),
      {
        field: 'contact_name',
        headerName: t('tech.calls.colContact'),
        flex: 1,
        minWidth: 200,
        type: 'text',
        filterable: false,
        cellRenderer: renderContact,
        valueGetter: (row) => row.contact_name || row.contact_value,
      },
      {
        field: 'call_provider',
        headerName: t('tech.calls.colCarrier'),
        width: 120,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: (row) => <Chip size="small" variant="outlined" label={providerLabel(t, row.call_provider)} />,
        valueGetter: (row) => providerLabel(t, row.call_provider),
      },
      {
        field: 'mode',
        headerName: t('tech.calls.colMode'),
        width: 150,
        type: 'enum',
        options: modeOptions(t),
        sortable: false,
        valueGetter: (row) => modeLabel(t, row.mode, row.ai_engine),
      },
      {
        field: 'direction',
        headerName: t('tech.calls.colDirection'),
        width: 120,
        type: 'enum',
        options: directionOptions(t),
        sortable: false,
        valueGetter: (row) => directionLabel(t, row.direction),
      },
      {
        field: 'call_purpose',
        headerName: t('tech.calls.colPurpose'),
        width: 150,
        type: 'enum',
        options: purposeOptions(t),
        sortable: false,
        valueGetter: (row) => purposeLabel(t, row.call_purpose),
      },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        width: 130,
        type: 'enum',
        options: statusOptions(t),
        cellRenderer: renderStatus,
        valueGetter: (row) => t(crmCallStatusView(crmToCallStatus(row.status)).labelKey),
      },
      {
        field: 'duration_seconds',
        headerName: t('tech.calls.colDuration'),
        width: 110,
        type: 'number',
        valueGetter: (row) => crmFormatDuration(row.duration_seconds),
      },
      {
        field: 'cost_amount',
        headerName: t('tech.calls.colCost'),
        width: 120,
        type: 'number',
        filterable: false,
        valueGetter: (row) => costText(row.cost_amount, row.cost_currency),
      },
      {
        field: 'created_by',
        headerName: t('tech.calls.colAgent'),
        width: 200,
        type: 'text',
        sortable: false,
        valueGetter: (row) => orDash(row.created_by),
      },
      {
        field: 'entity_type',
        headerName: t('tech.calls.colLeadType'),
        hide: true,
        width: 160,
        type: 'enum',
        options: leadTypeOptions(t),
        sortable: false,
        valueGetter: (row) => t(CRM_MOVE_LEAD_TYPE_KEY[row.entity_type]),
      },
    ],
    [t]
  );
}
