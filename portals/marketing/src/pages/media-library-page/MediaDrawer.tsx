import { useId } from 'react';
import { Chip, Drawer, Link, Stack, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DriveFileMoveOutlinedIcon from '@mui/icons-material/DriveFileMoveOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { formatBytes } from '@duncit/media-picker';
import { InfoRow, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import AssetPreview from './AssetPreview';
import { KIND_COLOR, KIND_LABEL, SOURCE_LABEL, STORE_LABEL, isImageKind } from './copy';
import CopyLinkButton from './CopyLinkButton';
import { DELETE_MEDIA_ASSET, type MediaAsset } from './queries';
import { useConfirmedDelete, type DeleteCopy } from './useConfirmedDelete';

const DELETE_COPY: DeleteCopy = {
  title: 'marketing.mediaLibrary.deleteTitle',
  message: 'marketing.mediaLibrary.deleteMessage',
  confirm: 'marketing.mediaLibrary.delete',
  done: 'marketing.mediaLibrary.deleted',
};

interface Props {
  /** The image to show; null keeps the drawer closed. */
  asset: MediaAsset | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (asset: MediaAsset) => void;
  onMove: (asset: MediaAsset) => void;
  /** The image was removed — the table re-reads its page. */
  onDeleted: () => void;
}

/** One image, large: what it is, where it came from, and the actions on it. */
export default function MediaDrawer({ asset, canEdit, onClose, onEdit, onMove, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { destroy, deleting } = useConfirmedDelete(DELETE_MEDIA_ASSET, DELETE_COPY, () => {
    onDeleted();
    onClose();
  });

  return (
    <Drawer anchor="right" open={!!asset} onClose={onClose} slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 480 } } } }}>
      {asset && (
        <Stack spacing={2} sx={{ p: 2 }} data-testid="media-drawer">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography id={titleId} variant="h6" component="h2" noWrap sx={{ flex: 1, minWidth: 0 }}>
              {asset.name}
            </Typography>
            <StatusChip size="small" status={asset.kind} colorMap={KIND_COLOR} label={t(KIND_LABEL[asset.kind])} />
            <Tooltip title={t('shell.common.close')}>
              <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
                <CloseIcon />
              </DuncitIconButton>
            </Tooltip>
          </Stack>
          <AssetPreview asset={asset} />
          <InfoRow
            label={t('marketing.mediaLibrary.details')}
            value={[
              ...(isImageKind(asset.kind) ? [t('marketing.mediaLibrary.dimensions', { vars: { width: String(asset.width), height: String(asset.height) } })] : []),
              formatBytes(asset.size_bytes),
              asset.mime,
            ].join(' · ')}
          />
          <InfoRow label={t('marketing.mediaLibrary.colStore')} value={t(STORE_LABEL[asset.storage])} />
          {asset.tags.length > 0 && (
            <InfoRow
              label={t('marketing.mediaLibrary.tags')}
              value={
                <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {asset.tags.map((tag) => (
                    <Chip key={tag} size="small" label={tag} />
                  ))}
                </Stack>
              }
            />
          )}
          <InfoRow
            label={t('marketing.mediaLibrary.colSource')}
            valueSx={{ overflowWrap: 'anywhere' }}
            value={
              <>
                {t(SOURCE_LABEL[asset.source])}
                {asset.source_url && (
                  <Typography variant="caption" component="p" color="text.secondary" data-testid="media-source-url">
                    {asset.source_url}
                  </Typography>
                )}
              </>
            }
          />
          <InfoRow
            label={t('marketing.mediaLibrary.colAdded')}
            value={t('marketing.mediaLibrary.addedBy', {
              vars: { name: asset.created_by_name || t('marketing.mediaLibrary.someone'), when: asset.created_at ? formatDateTime(new Date(asset.created_at)) : '' },
            })}
          />
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Link href={asset.url} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              <OpenInNewIcon fontSize="small" aria-hidden />
              {t('marketing.mediaLibrary.openFile')}
            </Link>
            <CopyLinkButton url={asset.url} />
            {canEdit && (
              <>
                <DuncitButton variant="outlined" startIcon={<EditIcon />} onClick={() => onEdit(asset)} data-testid="media-edit">
                  {t('marketing.mediaLibrary.edit')}
                </DuncitButton>
                <DuncitButton variant="outlined" startIcon={<DriveFileMoveOutlinedIcon />} onClick={() => onMove(asset)} data-testid="media-move">
                  {t('marketing.mediaLibrary.move')}
                </DuncitButton>
                <DuncitButton
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteOutlinedIcon />}
                  disabled={deleting}
                  onClick={() => fireAndForget(destroy(asset), logs.portal.marketing, 'media-library', 'deleteMediaAsset')}
                  data-testid="media-delete"
                >
                  {t('marketing.mediaLibrary.delete')}
                </DuncitButton>
              </>
            )}
          </Stack>
        </Stack>
      )}
    </Drawer>
  );
}
