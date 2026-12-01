import { Typography, Box } from '@mui/material';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import type { Translator } from '@duncit/app-settings';
import { foundColumn } from '../found-contacts/columns';
import { leadStatus, leadTypeLabel } from './labels';
import { LEAD_TYPES, type CrmAudienceLead } from './types';

const renderLead = (row: CrmAudienceLead) => (
  <Box sx={{ lineHeight: 1.2 }}>
    <Typography variant="body2" component="div" noWrap sx={{ fontWeight: 700 }}>
      {row.name || EM_DASH}
    </Typography>
    <Typography variant="caption" component="div" noWrap sx={{ color: 'text.secondary' }}>
      {[row.area, row.city].filter(Boolean).join(', ') || EM_DASH}
    </Typography>
  </Box>
);

/** The columns of a saved CRM audience's members: the leads, and what the mapping found for each. */
export function getMemberColumns(t: Translator['t'], formatDate: (date: Date) => string): DuncitColumn<CrmAudienceLead>[] {
  const columns = getLeadColumns(t, formatDate);
  const after = columns.findIndex((column) => column.field === 'phone') + 1;
  return [...columns.slice(0, after), foundColumn<CrmAudienceLead>(t), ...columns.slice(after)];
}

/** The columns of a CRM audience's leads, before and after it is saved. */
export function getLeadColumns(t: Translator['t'], formatDate: (date: Date) => string): DuncitColumn<CrmAudienceLead>[] {
  return [
    { field: 'name', headerName: t('marketing.crmAudience.columnLead'), type: 'text', flex: 1, minWidth: 220, cellRenderer: renderLead, valueGetter: (row) => row.name },
    {
      field: 'lead_type',
      headerName: t('marketing.crmAudience.columnType'),
      type: 'enum',
      options: LEAD_TYPES.map((value) => ({ value, label: leadTypeLabel(t, value) })),
      minWidth: 150,
      valueGetter: (row) => leadTypeLabel(t, row.lead_type),
    },
    { field: 'lead_status', headerName: t('marketing.crmAudience.columnStatus'), type: 'text', minWidth: 130, valueGetter: (row) => leadStatus(t, row) },
    { field: 'priority', headerName: t('marketing.crmAudience.columnPriority'), type: 'text', width: 120, valueGetter: (row) => row.priority },
    { field: 'quality_score', headerName: t('marketing.crmAudience.columnScore'), type: 'number', width: 130, valueGetter: (row) => row.quality_score ?? EM_DASH },
    { field: 'email', headerName: t('marketing.crmAudience.columnEmail'), type: 'text', sortable: false, filterable: false, minWidth: 190, valueGetter: (row) => row.email || EM_DASH },
    { field: 'phone', headerName: t('marketing.crmAudience.columnPhone'), type: 'text', sortable: false, filterable: false, minWidth: 140, valueGetter: (row) => row.phone || EM_DASH },
    { field: 'lead_source', headerName: t('marketing.crmAudience.columnSource'), type: 'text', sortable: false, filterable: false, minWidth: 130, valueGetter: (row) => row.lead_source || EM_DASH },
    { field: 'assigned_to', headerName: t('marketing.crmAudience.columnAssigned'), type: 'text', sortable: false, filterable: false, minWidth: 150, valueGetter: (row) => row.assigned_to || EM_DASH },
    dateColumn<CrmAudienceLead>({ field: 'last_activity_at', headerName: t('marketing.crmAudience.columnLastActivity'), hide: false, width: 170, formatDate }),
    dateColumn<CrmAudienceLead>({ field: 'created_at', headerName: t('shell.common.created'), width: 160, formatDate }),
  ];
}
