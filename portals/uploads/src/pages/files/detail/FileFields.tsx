import { Alert, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import CopyButton from '../../../components/CopyButton';
import { MEDIA_KIND, MEDIA_SOURCE, MEDIA_STATUS, MEDIA_STORE, MEDIA_SURFACE, MEDIA_VISIBILITY, vocabularyLabel } from '../../../lib/labels';
import type { FileDetail } from './queries';

/** Every field the server keeps for a file, each on its own labelled line. */
export default function FileFields({ file }: Readonly<{ file: FileDetail }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const when = (value: string | null | undefined) => (value ? formatDateTime(value) : EM_DASH);
  const dimensions =
    file.width && file.height ? t('uploads.detail.dimensionsValue', { vars: { width: file.width, height: file.height } }) : EM_DASH;
  const rows: Array<{ key: string; label: string; value: string }> = [
    { key: 'file_id', label: t('uploads.detail.fileId'), value: file.file_id },
    { key: 'store', label: t('uploads.detail.store'), value: vocabularyLabel(MEDIA_STORE, file.store, t) },
    { key: 'visibility', label: t('uploads.detail.visibility'), value: vocabularyLabel(MEDIA_VISIBILITY, file.visibility, t) },
    { key: 'description', label: t('uploads.detail.description'), value: file.description || EM_DASH },
    { key: 'kind', label: t('uploads.detail.kind'), value: vocabularyLabel(MEDIA_KIND, file.kind, t) },
    { key: 'status', label: t('uploads.detail.status'), value: vocabularyLabel(MEDIA_STATUS, file.status, t) },
    { key: 'mime', label: t('uploads.detail.mime'), value: file.mime_type || EM_DASH },
    { key: 'size', label: t('uploads.detail.size'), value: formatBytes(file.size_bytes) },
    { key: 'dimensions', label: t('uploads.detail.dimensions'), value: dimensions },
    { key: 'checksum', label: t('uploads.detail.checksum'), value: file.checksum_sha256 || EM_DASH },
    { key: 'folder', label: t('uploads.detail.folder'), value: file.folder || EM_DASH },
    { key: 'source', label: t('uploads.detail.source'), value: vocabularyLabel(MEDIA_SOURCE, file.source, t) },
    { key: 'surface', label: t('uploads.detail.surface'), value: vocabularyLabel(MEDIA_SURFACE, file.surface, t) },
    { key: 'origin', label: t('uploads.detail.origin'), value: file.origin || EM_DASH },
    { key: 'uploaded_by', label: t('uploads.detail.uploadedBy'), value: file.uploaded_by?.name || t('uploads.common.unknown') },
    { key: 'uploaded_at', label: t('uploads.detail.uploadedAt'), value: when(file.created_at) },
  ];
  if (file.status === 'DELETED') {
    rows.push(
      { key: 'deleted_by', label: t('uploads.detail.deletedBy'), value: file.deleted_by?.name || t('uploads.common.unknown') },
      { key: 'deleted_at', label: t('uploads.detail.deletedAt'), value: when(file.deleted_at) },
      { key: 'delete_reason', label: t('uploads.detail.deleteReason'), value: file.delete_reason || EM_DASH },
    );
  }

  return (
    <Stack spacing={1} data-testid="uploads-file-fields">
      {file.visibility === 'PRIVATE' ? (
        <Alert severity="info">{t('uploads.detail.privateNotice')}</Alert>
      ) : (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('uploads.detail.url')}
            </Typography>
            <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
              {file.public_url ?? file.url}
            </Typography>
          </Stack>
          <CopyButton text={file.public_url ?? file.url} label={t('uploads.detail.copyUrl')} />
        </Stack>
      )}
      {rows.map((row) => (
        <InfoRow key={row.key} variant="inline" label={row.label} value={row.value} />
      ))}
    </Stack>
  );
}
