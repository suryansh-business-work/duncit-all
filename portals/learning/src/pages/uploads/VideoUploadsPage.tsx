import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import AddIcon from '@mui/icons-material/Add';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import { Stack, useMediaQuery, useTheme } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import ManagerOnly from '../../components/ManagerOnly';
import { LEARNING_PORTAL_LOGGER, watchPath } from '../../lib/learning';
import { useVideoDownload } from '../../lib/useVideoDownload';
import BulkBar from './BulkBar';
import { LEARNING_VIDEOS_TABLE } from './queries';
import ReorderDialog from './ReorderDialog';
import StorageTotals from './StorageTotals';
import type { LearningVideoRow, LearningVideoStatus } from './types';
import { uploadColumns } from './uploadColumns';
import { UPLOADS_LOG_PAGE } from './uploadRules';
import UploadsFilters from './UploadsFilters';
import VideoUploadDialog from './upload-dialog';
import { useVideoRowActions } from './useVideoRowActions';

const getRowId = (row: LearningVideoRow) => row.id;

/** Starts an action the page does not wait for; a failure that escapes its own handling is logged against this screen. */
const run = (promise: Promise<unknown>, event: string) => fireAndForget(promise, LEARNING_PORTAL_LOGGER, UPLOADS_LOG_PAGE, event);

/** What the upload dialog is doing: closed, adding a video, or editing this one. */
type DialogState = { mode: 'closed' } | { mode: 'add' } | { mode: 'edit'; video: LearningVideoRow };

/**
 * Settings > Video uploads (managers): every training video in one table, with
 * how often it was watched, liked and discussed, and the tools to add, edit,
 * publish, delete and order them.
 */
export default function VideoUploadsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [portal, setPortal] = useState<string | null>(null);
  const [status, setStatus] = useState<LearningVideoStatus | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' });
  const [reorder, setReorder] = useState({ open: false, run: 0 });
  const [selected, setSelected] = useState<LearningVideoRow[]>([]);
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const refetch = useCallback(() => refetchRef.current?.(), []);
  const clearSelection = useCallback(() => clearRef.current?.(), []);
  const actions = useVideoRowActions({ refetch, clearSelection });
  const { remove, toggle } = actions;

  const fetchRows = useApolloTableFetch<LearningVideoRow>(client, LEARNING_VIDEOS_TABLE, 'learningVideosTable', { extraVariables: { portal, status } }, [portal, status]);
  const { download } = useVideoDownload();
  // Title and actions stay in view while the wide table scrolls; on a phone pinned columns would leave no room.
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const columns = useMemo(
    () =>
      uploadColumns(
        t,
        {
          onEdit: (video) => setDialog({ mode: 'edit', video }),
          onDelete: (row) => run(remove(row), 'delete'),
          onOpen: (row) => navigate(watchPath(row.id, { portal: row.portal })),
          onToggle: (row) => run(toggle(row), 'toggle'),
          onDownload: (row) => run(download(row.id), 'download'),
        },
        formatDateTime,
        wide,
      ),
    [t, remove, toggle, navigate, formatDateTime, download, wide],
  );
  const closeDialog = () => setDialog({ mode: 'closed' });

  return (
    <ManagerOnly>
      <Stack spacing={2}>
        <PageHeader
          title={t('learning.uploads.title')}
          subtitle={t('learning.uploads.subtitle')}
          actions={
            <Stack direction="row" spacing={1}>
              <DuncitButton variant="outlined" startIcon={<SwapVertIcon />} onClick={() => setReorder((current) => ({ open: true, run: current.run + 1 }))}>
                {t('learning.uploads.reorder')}
              </DuncitButton>
              <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setDialog({ mode: 'add' })} data-testid="learning-upload-add">
                {t('learning.uploads.add')}
              </DuncitButton>
            </Stack>
          }
        />
        <StorageTotals />
        <UploadsFilters portal={portal} status={status} onPortal={setPortal} onStatus={setStatus} />
        {selected.length > 0 && <BulkBar count={selected.length} onChange={(next) => run(actions.bulk(selected, next), 'bulk')} />}
        <DuncitTable
          tableId="learning-uploads"
          changeLogCount={false}
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          refetchRef={refetchRef}
          selection={{ onChange: setSelected, clearRef }}
          defaultSort={{ field: 'updated_at', dir: 'desc' }}
          searchPlaceholder={t('learning.uploads.searchPlaceholder')}
          emptyText={t('learning.uploads.empty')}
          ariaLabel={t('learning.uploads.title')}
        />
        <VideoUploadDialog
          open={dialog.mode !== 'closed'}
          onClose={closeDialog}
          defaults={{ portal: portal ?? undefined }}
          video={dialog.mode === 'edit' ? dialog.video : undefined}
          onSaved={refetch}
        />
        <ReorderDialog
          key={reorder.run}
          open={reorder.open}
          onClose={() => setReorder((current) => ({ ...current, open: false }))}
          initialPortal={portal}
          onSaved={refetch}
        />
      </Stack>
    </ManagerOnly>
  );
}
