import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PublishOutlinedIcon from '@mui/icons-material/PublishOutlined';
import UnpublishedOutlinedIcon from '@mui/icons-material/UnpublishedOutlined';
import { Tooltip } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { LearningVideoRow } from './types';

export interface RowExtrasHandlers {
  onOpen: (row: LearningVideoRow) => void;
  onToggle: (row: LearningVideoRow) => void;
  /** Saves the stored file; drafts included. */
  onDownload: (row: LearningVideoRow) => void;
}

/** The actions a row has beside Edit and Delete: watch it as a viewer would, download its file, and publish or move it back to draft. */
export default function RowExtras({ row, onOpen, onToggle, onDownload }: Readonly<RowExtrasHandlers & { row: LearningVideoRow }>) {
  const { t } = useTranslation();
  const published = row.status === 'PUBLISHED';
  const open = t('learning.uploads.rowOpen', { vars: { title: row.title } });
  const toggle = t(published ? 'learning.uploads.rowUnpublish' : 'learning.uploads.rowPublish', { vars: { title: row.title } });
  const download = t('learning.video.download', { vars: { title: row.title } });
  return (
    <>
      <Tooltip title={download}>
        <DuncitIconButton size="small" aria-label={download} onClick={() => onDownload(row)} data-testid="row-action-download">
          <FileDownloadOutlinedIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Tooltip title={open}>
        <DuncitIconButton size="small" aria-label={open} onClick={() => onOpen(row)} data-testid="row-action-open">
          <OpenInNewIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Tooltip title={toggle}>
        <DuncitIconButton size="small" aria-label={toggle} onClick={() => onToggle(row)} data-testid="row-action-toggle">
          {published ? <UnpublishedOutlinedIcon fontSize="small" /> : <PublishOutlinedIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
    </>
  );
}
