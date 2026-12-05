import { useMemo, useState } from 'react';
import { Alert, Box, List, ListItem, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import FolderTrail from '../../../media-library-page/FolderTrail';
import { useLibraryBrowse } from '../../../media-library-page/useLibraryBrowse';
import type { ReelProject } from '../../types';
import type { ReelActions } from '../useReelActions';
import MediaThumb from '../MediaThumb';
import DriveBrowser from './DriveBrowser';
import LibraryFiles from './LibraryFiles';

interface Props {
  project: ReelProject;
  actions: ReelActions;
}

const TEXT_SLOTS = { primary: { noWrap: true, variant: 'body2' }, secondary: { noWrap: true, variant: 'caption' } } as const;

/**
 * The Marketing Media Library as a shelf: step through its folders and add
 * its files — kept on ImageKit or the VPS — to the reel. A Drive folder of the
 * library opens its Google Drive files, added the way the reel's own Drive
 * footage is.
 */
export default function LibraryTab({ project, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const [folderId, setFolderId] = useState<string | null>(null);
  const { browse, error } = useLibraryBrowse(folderId);
  const folder = browse?.folder ?? null;
  const heldUrls = useMemo(() => new Set(project.assets.map((asset) => asset.url)), [project.assets]);
  const heldFileIds = useMemo(() => new Set(project.assets.flatMap((asset) => (asset.drive_file_id ? [asset.drive_file_id] : []))), [project.assets]);

  return (
    <Stack sx={{ minHeight: 0, flex: 1 }} data-testid="reel-library-tab">
      <Typography variant="caption" sx={{ color: 'text.secondary', px: 2, pt: 1, pb: 0.5 }}>
        {t('ai.reels.library.hint')}
      </Typography>
      <Box sx={{ px: 1.5, pb: 0.5 }}>
        <FolderTrail path={browse?.path ?? []} onOpen={setFolderId} />
      </Box>
      {error && (
        <Alert severity="error" sx={{ m: 1.5 }} data-testid="reel-library-browse-error">
          {parseApiError(error, t('ai.reels.library.failed'))}
        </Alert>
      )}
      {(browse?.folders.length ?? 0) > 0 && (
        <List dense disablePadding aria-label={t('ai.reels.library.foldersLabel')} sx={{ flexShrink: 0, maxHeight: '40%', overflowY: 'auto' }}>
          {browse?.folders.map((child) => (
            <ListItem key={child.id} disablePadding data-testid={`reel-library-folder-${child.id}`}>
              <ListItemButton onClick={() => setFolderId(child.id)} sx={{ gap: 1.5, py: 0.75 }}>
                <MediaThumb kind="FOLDER" src="" />
                <ListItemText primary={child.name} secondary={child.source === 'DRIVE' ? t('ai.reels.library.driveFolder') : undefined} slotProps={TEXT_SLOTS} />
                <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      )}
      {folder?.source === 'DRIVE' && <DriveBrowser key={folder.id} rootFolderId={folder.drive_folder_id} heldFileIds={heldFileIds} onAdd={actions.addDriveFiles} />}
      {!error && folder?.source !== 'DRIVE' && <LibraryFiles folderId={folderId} heldUrls={heldUrls} onAdd={actions.addUploads} />}
    </Stack>
  );
}
