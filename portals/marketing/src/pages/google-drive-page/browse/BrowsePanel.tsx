import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { PLACE_LABEL, type DrivePlace } from '../copy';
import { GOOGLE_SHARED_DRIVES, type DriveFile, type DriveSharedDrive } from '../queries';
import type { DrivePowers } from '../roles';
import BrowseToolbar from './BrowseToolbar';
import { getDriveColumns } from './driveColumns';
import DriveTrail from './DriveTrail';
import FileDrawer from './FileDrawer';
import { listingInput, sharedDriveName, sharedDriveOf, type BrowseState } from './listing';
import { useDriveListing } from './useDriveListing';

const getRowId = (row: DriveFile) => row.id;
const searchOf = (row: DriveFile) => `${row.name} ${row.owners.join(' ')}`;
const START: BrowseState = { place: 'MY_DRIVE', kind: null, text: '', trail: [] };

/**
 * Drive, browsed: My Drive, Shared with me, everything or a Shared Drive, a
 * folder at a time or searched by name and contents, filtered by kind. A
 * folder opens in place; a file opens its drawer. Pages of 100 load on
 * demand, so a folder of thousands of files stays quick.
 */
export default function BrowsePanel({ powers }: Readonly<{ powers: DrivePowers }>) {
  const { t } = useTranslation();
  const [state, setState] = useState<BrowseState>(START);
  const [opened, setOpened] = useState<DriveFile | null>(null);
  const input = useMemo(() => listingInput(state), [state]);
  const { listing, loading, error, hasMore, loadMore, loadingMore } = useDriveListing(input);
  const drives = useQuery<{ googleSharedDrives: DriveSharedDrive[] }>(GOOGLE_SHARED_DRIVES, { fetchPolicy: 'cache-first' }).data?.googleSharedDrives ?? [];
  const columns = useMemo(() => getDriveColumns(t), [t]);
  const files = listing?.files;
  const fetchRows = useMemo(() => clientTableFetch(files ?? [], searchOf, columns), [files, columns]);
  const driveId = sharedDriveOf(state.place);
  const rootLabel = driveId ? sharedDriveName(driveId, drives) : t(PLACE_LABEL[state.place as keyof typeof PLACE_LABEL]);

  const open = (file: DriveFile) => {
    if (file.kind === 'FOLDER') setState((prev) => ({ ...prev, text: '', trail: [...prev.trail, { id: file.id, name: file.name }] }));
    else setOpened(file);
  };

  return (
    <Stack spacing={2} data-testid="drive-browse-panel">
      <BrowseToolbar
        key={`${state.place}:${state.trail.length}`}
        place={state.place}
        kind={state.kind}
        text={state.text}
        onPlace={(place: DrivePlace) => setState({ ...START, kind: state.kind, place })}
        onKind={(kind) => setState((prev) => ({ ...prev, kind }))}
        onSearch={(text) => setState((prev) => ({ ...prev, text }))}
      />
      <DriveTrail rootLabel={rootLabel} trail={state.trail} onGo={(index) => setState((prev) => ({ ...prev, text: '', trail: prev.trail.slice(0, index + 1) }))} />
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {listing?.incomplete && (
        <Alert severity="info" data-testid="drive-incomplete">
          {t('marketing.googleDrive.incomplete')}
        </Alert>
      )}
      {loading && <Loader />}
      {files && (
        <DuncitTable<DriveFile>
          ariaLabel={t('marketing.googleDrive.filesTable')}
          tableId="marketing-google-drive-files"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          onRowClick={open}
          emptyText={t(state.text ? 'marketing.googleDrive.noResults' : 'marketing.googleDrive.emptyFolder')}
          searchPlaceholder={t('marketing.googleDrive.filterLoaded')}
        />
      )}
      {files && hasMore && (
        <DuncitButton variant="outlined" loading={loadingMore} onClick={loadMore} sx={{ alignSelf: 'center' }} data-testid="drive-load-more">
          {t('marketing.googleDrive.loadMore', { vars: { count: String(files.length) } })}
        </DuncitButton>
      )}
      <FileDrawer file={opened} powers={powers} onClose={() => setOpened(null)} />
    </Stack>
  );
}
