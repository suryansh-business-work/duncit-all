import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { uploadsLog } from '../../lib/logger';
import FileDrawer from './detail/FileDrawer';
import FileManager from './FileManager';
import FilesTable from './FilesTable';
import StoreFilterToggle from './StoreFilterToggle';
import type { FileRow } from './queries';
import { useFilesParams } from './useFilesParams';

/** The two ways to look at the files; the choice rides in the URL as `?view=`. */
type FilesView = 'table' | 'grid';
const VIEW_PARAM = 'view';
const ID_PREFIX = 'uploads-files-view';

/**
 * Files: every file recorded on Duncit, as a server-side table or as a file
 * manager walking the folders. Both share the store filter (in the URL) and
 * the same details drawer.
 */
export default function FilesPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { store, setStore, path, setPath } = useFilesParams();
  const [open, setOpen] = useState<FileRow | null>(null);
  const tableRefetch = useRef<(() => void) | null>(null);
  const items = useMemo<DuncitTabItem<FilesView>[]>(
    () => [
      { value: 'table', label: t('uploads.files.viewTable') },
      { value: 'grid', label: t('uploads.files.viewGrid') },
    ],
    [t],
  );
  const tabs = useTabParam<FilesView>({ items, fallback: 'table', param: VIEW_PARAM });
  // A delete or a rescan changes what both views show: the grid refetches its
  // page, and the file manager's folder query is refreshed by name.
  const onChanged = useCallback(() => {
    tableRefetch.current?.();
    fireAndForget(client.refetchQueries({ include: ['UploadsBrowse'] }), uploadsLog, 'FilesPage', 'refetchBrowse');
  }, [client]);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('uploads.files.title')} subtitle={t('uploads.files.subtitle')} />
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t('uploads.files.viewLabel')} searchable={false} />
        <StoreFilterToggle store={store} onChange={setStore} />
      </Stack>
      <Box {...tabPanelProps(ID_PREFIX, tabs.value)}>
        {tabs.value === 'table' ? (
          <FilesTable store={store} onOpen={setOpen} refetchRef={tableRefetch} />
        ) : (
          <FileManager store={store} path={path} onNavigate={setPath} onOpen={setOpen} />
        )}
      </Box>
      <FileDrawer row={open} onClose={() => setOpen(null)} onChanged={onChanged} />
    </Stack>
  );
}
