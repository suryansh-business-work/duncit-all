import { useId } from 'react';
import { Divider, Drawer, Stack, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { formatBytes } from '@duncit/media-picker';
import { EM_DASH } from '@duncit/table';
import { InfoRow, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { IMPORTABLE_KINDS, KIND_COLOR, KIND_LABEL } from '../copy';
import type { DriveFile } from '../queries';
import type { DrivePowers } from '../roles';
import FilePermissions from './FilePermissions';
import FilePreview from './FilePreview';
import ImportToLibraryButton from './ImportToLibraryButton';

interface Props {
  /** The file to show; null keeps the drawer closed. */
  file: DriveFile | null;
  powers: DrivePowers;
  onClose: () => void;
}

const sizeOf = (file: DriveFile): string => (file.size_bytes > 0 ? formatBytes(file.size_bytes) : EM_DASH);

/** One Drive file: its preview, what it is, links to open and download it, copying it into the Media Library, and who can open it. */
export default function FileDrawer({ file, powers, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });

  return (
    <Drawer anchor="right" open={!!file} onClose={onClose} slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 520 } } } }}>
      {file && (
        <Stack spacing={2} sx={{ p: 2 }} data-testid="drive-file-drawer">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography id={titleId} variant="h6" component="h2" noWrap sx={{ flex: 1, minWidth: 0 }}>
              {file.name}
            </Typography>
            <StatusChip size="small" status={file.kind} colorMap={KIND_COLOR} label={t(KIND_LABEL[file.kind])} />
            <Tooltip title={t('shell.common.close')}>
              <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
                <CloseIcon />
              </DuncitIconButton>
            </Tooltip>
          </Stack>
          <FilePreview file={file} />
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {file.web_view_link && (
              <DuncitButton variant="outlined" startIcon={<OpenInNewIcon />} href={file.web_view_link} target="_blank" rel="noopener noreferrer" data-testid="drive-open">
                {t('marketing.googleDrive.openInDrive')}
              </DuncitButton>
            )}
            {file.download_url && (
              <DuncitButton variant="outlined" startIcon={<DownloadIcon />} href={file.download_url} target="_blank" rel="noopener noreferrer" data-testid="drive-download">
                {t('marketing.googleDrive.download')}
              </DuncitButton>
            )}
            {powers.import && IMPORTABLE_KINDS.has(file.kind) && <ImportToLibraryButton file={file} />}
          </Stack>
          <Stack spacing={0.5}>
            <InfoRow label={t('marketing.googleDrive.colSize')} value={sizeOf(file)} />
            <InfoRow label={t('marketing.googleDrive.dimensions')} value={file.width > 0 && file.height > 0 ? t('marketing.googleDrive.dimensionsValue', { vars: { width: String(file.width), height: String(file.height) } }) : EM_DASH} />
            <InfoRow label={t('marketing.googleDrive.mimeType')} value={file.mime_type || EM_DASH} />
            <InfoRow label={t('marketing.googleDrive.colOwner')} value={file.owners.join(', ') || EM_DASH} />
            <InfoRow label={t('marketing.googleDrive.created')} value={file.created_at ? formatDateTime(file.created_at) : EM_DASH} />
            <InfoRow label={t('marketing.googleDrive.colModified')} value={file.modified_at ? formatDateTime(file.modified_at) : EM_DASH} />
          </Stack>
          <Divider />
          <FilePermissions file={file} canManage={powers.manage} />
        </Stack>
      )}
    </Drawer>
  );
}
