import { useMemo } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { ClickstreamDeletionCount, ClickstreamDeletionPreview } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { asBytes, asCount, type Translate } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import RowsTable from '../common/RowsTable';

const searchOf = (row: ClickstreamDeletionCount) => row.data_type;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamDeletionCount>> => [
  { field: 'data_type', headerName: t('analytics.clickstream.data.type'), type: 'text', flex: 1, minWidth: 170 },
  { field: 'rows', headerName: t('analytics.clickstream.delete.rows'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.rows) },
  { field: 'files', headerName: t('analytics.clickstream.storage.files'), type: 'number', width: 100, cellRenderer: (row) => asCount(row.files) },
  { field: 'bytes', headerName: t('analytics.clickstream.col.bytes'), type: 'number', width: 120, cellRenderer: (row) => asBytes(row.bytes) },
  {
    field: 'action',
    headerName: t('analytics.clickstream.delete.action'),
    type: 'text',
    width: 160,
    cellRenderer: (row) => t(row.action === 'UNSET' ? 'analytics.clickstream.delete.actionUnset' : 'analytics.clickstream.delete.actionDelete'),
  },
];

interface Props {
  preview: ClickstreamDeletionPreview;
  canExecute: boolean;
  onDelete: () => void;
  onBack: () => void;
}

/** What the deletion would remove — counted, nothing deleted yet — in exact words and its time zone. */
export default function DeletePreview({ preview, canExecute, onDelete, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const cols = useMemo(() => columns(t), [t]);
  const nothing = preview.total_rows === 0 && preview.total_files === 0;
  return (
    <SectionCard title={t('analytics.clickstream.delete.previewTitle')} subtitle={t('analytics.clickstream.delete.previewSubtitle', { vars: { environment: preview.environment } })}>
      <Stack spacing={2} data-testid="clickstream-delete-preview-result">
        <Alert severity="info" data-testid="clickstream-delete-scope-text">
          {preview.scope}
        </Alert>
        <Typography variant="body2" color="text.secondary">
          {t('analytics.clickstream.delete.timing', { vars: { timezone: preview.timezone, asOf: formatDateTime(preview.as_of), expires: formatDateTime(preview.expires_at) } })}
        </Typography>
        <KpiGrid
          testId="clickstream-delete-totals"
          tiles={[
            { id: 'rows', label: t('analytics.clickstream.delete.rows'), value: asCount(preview.total_rows) },
            { id: 'files', label: t('analytics.clickstream.storage.files'), value: asCount(preview.total_files) },
            { id: 'bytes', label: t('analytics.clickstream.delete.freed'), value: asBytes(preview.recoverable_bytes) },
          ]}
        />
        <RowsTable tableId="clickstream-delete-counts" rows={preview.counts} columns={cols} getRowId={(row) => row.data_type} searchOf={searchOf} ariaLabel={t('analytics.clickstream.delete.previewTitle')} />
        {preview.skipped.length > 0 && <Alert severity="warning">{t('analytics.clickstream.delete.skipped', { vars: { list: preview.skipped.join(', ') } })}</Alert>}
        {preview.note && <Typography variant="body2">{preview.note}</Typography>}
        {!canExecute && <Alert severity="info">{t('analytics.clickstream.delete.previewOnly')}</Alert>}
        <Stack direction="row" spacing={1}>
          <DuncitButton onClick={onBack}>{t('analytics.clickstream.delete.changeScope')}</DuncitButton>
          {canExecute && (
            <DuncitButton color="error" variant="contained" disabled={nothing} onClick={onDelete} data-testid="clickstream-delete-start">
              {t('analytics.clickstream.delete.deleteNow')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </SectionCard>
  );
}
