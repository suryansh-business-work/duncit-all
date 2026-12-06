import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import DriveBrowser from '../reels/studio/sources/DriveBrowser';
import type { DriveSource } from '../reels/studio/sources/useDriveFolder';
import type { ReelDriveEntry, ReelDriveStatus } from '../reels/types';
import { MEDIA_LIBRARY_DRIVE_FOLDER, MEDIA_LIBRARY_DRIVE_STATUS, type MediaFolder } from './queries';

const NOTHING_HELD: ReadonlySet<string> = new Set();

interface Props {
  folder: MediaFolder;
  canEdit: boolean;
  /** A Drive file to copy into the library — the add dialog opens with it. */
  onPick: (entry: ReelDriveEntry) => void;
}

/**
 * A Drive folder of the library, read live from Google Drive: nothing in it is
 * copied until a person adds a file, which copies that one file into the
 * library where banners and reels can use it.
 */
export default function LibraryDriveView({ folder, canEdit, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const statusQuery = useQuery<{ mediaLibraryDriveStatus: ReelDriveStatus }>(MEDIA_LIBRARY_DRIVE_STATUS, { fetchPolicy: 'cache-first' });
  const status = statusQuery.data?.mediaLibraryDriveStatus ?? null;
  const source = useMemo<DriveSource>(
    () => ({ query: MEDIA_LIBRARY_DRIVE_FOLDER, field: 'mediaLibraryDriveFolder', variables: (driveFolderId) => ({ folder_id: folder.id, drive_folder_id: driveFolderId }) }),
    [folder.id],
  );
  const addLabels = useMemo(
    () => ({ add: t('marketing.mediaLibrary.driveAdd'), addFile: (name: string) => t('marketing.mediaLibrary.driveAddFile', { vars: { name } }) }),
    [t],
  );
  const onAdd = (_ids: string[], entries: ReelDriveEntry[]) => {
    entries.forEach(onPick);
    return Promise.resolve();
  };

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', minHeight: 360 }} data-testid="media-drive-view">
      <Stack spacing={0.5} sx={{ px: 2, pt: 1.5, pb: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.mediaLibrary.driveViewHint')}
        </Typography>
        {status?.configured && (
          <Typography variant="caption" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }} data-testid="media-drive-share">
            {status.source === 'OAUTH'
              ? t('marketing.mediaLibrary.driveReadsAs', { vars: { email: status.account_email } })
              : t('marketing.mediaLibrary.driveShareWith', { vars: { email: status.service_account_email } })}
          </Typography>
        )}
      </Stack>
      {/* Nothing until the status is known, so Drive is never asked for a folder it cannot read. */}
      {status?.configured === false && (
        <Alert severity="warning" sx={{ m: 1.5 }} data-testid="media-drive-not-configured">
          {t('marketing.mediaLibrary.driveNotConfigured')}
        </Alert>
      )}
      {status?.configured && <DriveBrowser rootFolderId={folder.drive_folder_id} heldFileIds={NOTHING_HELD} onAdd={onAdd} canAdd={canEdit} source={source} addLabels={addLabels} />}
    </Paper>
  );
}
