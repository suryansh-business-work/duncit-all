import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Grid, InputAdornment, Skeleton, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { formatCount } from '../../lib/format';
import { FileCard, FolderTile } from './BrowseTiles';
import FolderBreadcrumbs from './FolderBreadcrumbs';
import { UPLOADS_BROWSE, type BrowseData, type BrowseVars, type FileRow } from './queries';
import { storeVariable, type StoreFilter } from './useFilesParams';

interface FileManagerProps {
  store: StoreFilter;
  path: string;
  onNavigate: (path: string) => void;
  onOpen: (row: FileRow) => void;
}

/**
 * The File manager view: one folder at a time, its sub-folders as tiles and
 * its files as cards, every one a real button (Tab to it, Enter to open). The
 * breadcrumb walks back up; the folder rides in the URL, so Back to a shared
 * link opens the same folder.
 */
export default function FileManager({ store, path, onNavigate, onOpen }: Readonly<FileManagerProps>) {
  const { t, locale } = useTranslation();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim());
  const { data, loading, error, refetch } = useQuery<BrowseData, BrowseVars>(UPLOADS_BROWSE, {
    variables: { path, store: storeVariable(store), search: term || null },
    fetchPolicy: 'cache-and-network',
  });
  const browse = data?.uploadsBrowse;
  const empty = browse && browse.folders.length === 0 && browse.files.length === 0;
  const emptyText = term ? t('uploads.files.browseNoMatch') : t('uploads.files.browseEmpty');

  return (
    <Stack spacing={2} data-testid="uploads-file-manager">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <FolderBreadcrumbs path={path} onNavigate={onNavigate} />
        <TextField
          size="small"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('uploads.files.browseSearch')}
          slotProps={{
            htmlInput: { 'aria-label': t('uploads.files.browseSearch') },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
        />
      </Stack>
      {error && !browse ? (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={() => refetch()}>
              {t('shell.common.retry')}
            </DuncitButton>
          }
        >
          {t('uploads.common.loadFailed')}
        </Alert>
      ) : null}
      {loading && !browse ? <Skeleton variant="rounded" height={240} data-testid="uploads-browse-loading" /> : null}
      {browse ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} role="status">
          {t('uploads.files.browseCount', { vars: { folders: formatCount(browse.folders.length, locale), files: formatCount(browse.total_files, locale) } })}
        </Typography>
      ) : null}
      {empty ? <Alert severity="info">{emptyText}</Alert> : null}
      {browse && !empty ? (
        <Grid container spacing={1.5}>
          {browse.folders.map((folder) => (
            <FolderTile key={folder.path} folder={folder} onOpen={onNavigate} />
          ))}
          {browse.files.map((file) => (
            <FileCard key={file.id} file={file} onOpen={onOpen} />
          ))}
        </Grid>
      ) : null}
    </Stack>
  );
}
