import { useQuery } from '@apollo/client/react';
import { Divider, Stack } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import DetailsDrawer from '../../../components/DetailsDrawer';
import { useCanManageUploads } from '../../../lib/roles';
import type { FileRow } from '../queries';
import AuditSection from './AuditSection';
import DeleteFileDialog from './DeleteFileDialog';
import FileFields from './FileFields';
import FilePreview from './FilePreview';
import HistoryTimeline from './HistoryTimeline';
import { UPLOADED_FILE, type FileDetailData } from './queries';
import { useFileActions } from './useFileActions';

interface FileDrawerProps {
  row: FileRow | null;
  onClose: () => void;
  /** After a delete or rescan, so the list behind the drawer refreshes too. */
  onChanged: () => void;
}

/** One file in full: a large preview, every field, its AI audit, its history, and Delete. */
export default function FileDrawer({ row, onClose, onChanged }: Readonly<FileDrawerProps>) {
  const { t } = useTranslation();
  const canManage = useCanManageUploads();
  const { data, loading, error } = useQuery<FileDetailData, { id: string }>(UPLOADED_FILE, {
    variables: { id: row?.id ?? '' },
    skip: !row,
    fetchPolicy: 'cache-and-network',
  });
  const detail = data?.uploadedFile;
  const file = detail?.file;
  const actions = useFileActions(row?.id ?? null, onChanged);

  return (
    <DetailsDrawer open={row !== null} title={row?.file_name ?? ''} subtitle={row?.folder || undefined} onClose={onClose}>
      <QueryGuard
        loading={loading && !detail}
        error={error}
        errorText={t('uploads.detail.loadFailed')}
        notFound={!loading && !error && !detail}
        notFoundText={t('uploads.detail.notFound')}
      >
        {() =>
          file && detail ? (
            <Stack spacing={2.5}>
              <FilePreview file={file} />
              {canManage && file.status === 'ACTIVE' ? (
                <DuncitButton
                  color="error"
                  variant="outlined"
                  startIcon={<DeleteOutlineIcon />}
                  onClick={actions.openDelete}
                  sx={{ alignSelf: 'flex-start' }}
                  data-testid="uploads-delete"
                >
                  {t('uploads.delete.open')}
                </DuncitButton>
              ) : null}
              <FileFields file={file} />
              <Divider />
              <AuditSection file={file} canRescan={canManage} rescanning={actions.rescanning} onRescan={actions.rescan} />
              <Divider />
              <HistoryTimeline events={detail.events} />
              <DeleteFileDialog
                open={actions.deleteOpen}
                fileName={file.file_name}
                deleting={actions.deleting}
                errorMessage={actions.deleteError}
                onClose={actions.closeDelete}
                onDelete={actions.remove}
              />
            </Stack>
          ) : null
        }
      </QueryGuard>
    </DetailsDrawer>
  );
}
