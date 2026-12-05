import { Chip, Stack } from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import AddToDriveIcon from '@mui/icons-material/AddToDrive';
import { useTranslation } from '@duncit/app-settings';
import type { MediaFolder } from './queries';

interface Props {
  folders: readonly MediaFolder[];
  onOpen: (folderId: string) => void;
}

/** The folders inside the open one, each a button that opens it; a Drive folder carries the Drive mark. */
export default function FolderChips({ folders, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  if (folders.length === 0) return null;
  return (
    <Stack component="ul" direction="row" spacing={1} useFlexGap aria-label={t('marketing.mediaLibrary.folders')} sx={{ flexWrap: 'wrap', listStyle: 'none', m: 0, p: 0 }} data-testid="media-folders">
      {folders.map((folder) => (
        <li key={folder.id}>
          <Chip
            clickable
            variant="outlined"
            icon={folder.source === 'DRIVE' ? <AddToDriveIcon /> : <FolderOutlinedIcon />}
            label={
              folder.source === 'DRIVE'
                ? t('marketing.mediaLibrary.driveFolderChip', { vars: { name: folder.name } })
                : t('marketing.mediaLibrary.folderChip', { vars: { name: folder.name, files: String(folder.file_count), folders: String(folder.folder_count) } })
            }
            onClick={() => onOpen(folder.id)}
            data-testid={`media-folder-${folder.id}`}
          />
        </li>
      ))}
    </Stack>
  );
}
