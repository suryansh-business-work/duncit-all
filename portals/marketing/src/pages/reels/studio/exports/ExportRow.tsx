import { Chip, LinearProgress, ListItem, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DownloadIcon from '@mui/icons-material/Download';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { formatBytes } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { formatReelDuration } from '../../format';
import type { ReelExportRecord } from '../../export.queries';
import { useCopyLink } from '../export/useCopyLink';
import { EXPORT_ENGINE_LABEL, EXPORT_STATUS_COLOR, EXPORT_STATUS_LABEL, isActiveExport } from './copy';

interface Props {
  row: ReelExportRecord;
  onCancel: (row: ReelExportRecord) => void;
  onDelete: (row: ReelExportRecord) => void;
}

/** The facts under an export's name: when, who, how long, how big — only the ones it has. */
function useFacts(row: ReelExportRecord): string {
  const { formatDateTime } = useDateFormat();
  return [
    row.created_at ? formatDateTime(row.created_at) : '',
    row.requested_by,
    row.duration_ms > 0 ? formatReelDuration(row.duration_ms) : '',
    row.width > 0 ? `${row.width}×${row.height}` : '',
    row.status === 'READY' ? formatBytes(row.size_bytes) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * One export: its file, where it stands, and what can be done with it —
 * download or copy the link of a finished one, follow a cloud render's run,
 * cancel one still going, delete one with its file.
 */
export default function ExportRow({ row, onCancel, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = useCopyLink();
  const facts = useFacts(row);
  const active = isActiveExport(row.status);
  const measured = row.engine === 'CLOUD' && row.progress > 0;
  const link = row.download_url;

  return (
    <ListItem divider sx={{ px: 0, flexDirection: 'column', alignItems: 'stretch', gap: 1 }} data-testid={`reel-export-row-${row.id}`}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {row.file_name}
        </Typography>
        <Chip size="small" color={EXPORT_STATUS_COLOR[row.status]} label={t(EXPORT_STATUS_LABEL[row.status])} />
        <Chip size="small" variant="outlined" label={t(EXPORT_ENGINE_LABEL[row.engine])} />
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {facts}
      </Typography>
      {active && (
        <LinearProgress
          variant={measured ? 'determinate' : 'indeterminate'}
          value={measured ? Math.round(row.progress * 100) : undefined}
          aria-label={t('ai.reels.exports.progressLabel', { vars: { name: row.file_name } })}
        />
      )}
      {row.error && row.status !== 'READY' && (
        <Typography variant="caption" sx={{ color: 'error.main' }} data-testid={`reel-export-error-${row.id}`}>
          {row.error}
        </Typography>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {link && (
          <>
            <DuncitButton size="small" component="a" href={link} download={row.file_name} startIcon={<DownloadIcon />}>
              {t('ai.reels.exports.download')}
            </DuncitButton>
            <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={() => copy(link)}>
              {t('ai.reels.export.copyLink')}
            </DuncitButton>
          </>
        )}
        {row.run_url && (
          <DuncitButton size="small" component="a" href={row.run_url} target="_blank" rel="noopener noreferrer" startIcon={<OpenInNewIcon />}>
            {t('ai.reels.exports.openRun')}
          </DuncitButton>
        )}
        {active ? (
          <DuncitButton size="small" onClick={() => onCancel(row)} data-testid={`reel-export-cancel-${row.id}`}>
            {t('shell.common.cancel')}
          </DuncitButton>
        ) : (
          <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => onDelete(row)} data-testid={`reel-export-delete-${row.id}`}>
            {t('shell.common.delete')}
          </DuncitButton>
        )}
      </Stack>
    </ListItem>
  );
}
