import { useApolloClient } from '@apollo/client/react';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import CreateNewFolderOutlinedIcon from '@mui/icons-material/CreateNewFolderOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { STORE_FILTERS, storeFilterOf, type StoreFilter } from './copy';
import FolderChips from './FolderChips';
import FolderTrail from './FolderTrail';
import { DELETE_MEDIA_FOLDER, type MediaFolder, type MediaLibraryBrowse } from './queries';
import { useConfirmedDelete, type DeleteCopy } from './useConfirmedDelete';

const DELETE_COPY: DeleteCopy = {
  title: 'marketing.mediaLibrary.folderDeleteTitle',
  message: 'marketing.mediaLibrary.folderDeleteMessage',
  confirm: 'marketing.mediaLibrary.delete',
  done: 'marketing.mediaLibrary.folderDeleted',
};

interface Props {
  browse: MediaLibraryBrowse | null;
  error: unknown;
  canEdit: boolean;
  store: StoreFilter;
  onStore: (store: StoreFilter) => void;
  onOpen: (folderId: string | null) => void;
  onNewFolder: () => void;
  onEditFolder: (folder: MediaFolder) => void;
}

/**
 * The open folder: where it sits, the folders in it, and what can be done
 * here — a new folder (only inside a library folder: a Drive folder shows only
 * Drive), changing or removing this folder, and narrowing the list to a store.
 */
export default function FolderBar({ browse, error, canEdit, store, onStore, onOpen, onNewFolder, onEditFolder }: Readonly<Props>) {
  const { t } = useTranslation();
  const folder = browse?.folder ?? null;
  const isDrive = folder?.source === 'DRIVE';
  const client = useApolloClient();
  // A removed folder takes the page back to the folder it was in, read afresh so it no longer lists it.
  const { destroy, deleting } = useConfirmedDelete(DELETE_MEDIA_FOLDER, DELETE_COPY, () => {
    client.cache.evict({ fieldName: 'mediaLibraryBrowse' });
    client.cache.gc();
    onOpen(folder?.parent_id ?? null);
  });

  if (error) {
    return (
      <Alert severity="error" data-testid="media-folder-load-error" action={<DuncitButton onClick={() => onOpen(null)}>{t('marketing.mediaLibrary.folderTop')}</DuncitButton>}>
        {parseApiError(error, t('marketing.mediaLibrary.folderLoadFailed'))}
      </Alert>
    );
  }

  return (
    <Stack spacing={1.5} data-testid="media-folder-bar">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} useFlexGap sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
        <FolderTrail path={browse?.path ?? []} onOpen={onOpen} />
        <Stack direction="row" spacing={1} useFlexGap sx={{ ml: { sm: 'auto' }, flexWrap: 'wrap', alignItems: 'center' }}>
          {!isDrive && (
            <TextField
              select
              size="small"
              label={t('marketing.mediaLibrary.storeFilter')}
              value={store}
              onChange={(event) => onStore(storeFilterOf(event.target.value))}
              sx={{ minWidth: 160 }}
              slotProps={{ htmlInput: { 'data-testid': 'media-store-filter' } }}
            >
              {STORE_FILTERS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {t(option.label)}
                </MenuItem>
              ))}
            </TextField>
          )}
          {canEdit && !isDrive && (
            <DuncitButton variant="outlined" startIcon={<CreateNewFolderOutlinedIcon />} onClick={onNewFolder} data-testid="media-folder-new">
              {t('marketing.mediaLibrary.folderNew')}
            </DuncitButton>
          )}
          {canEdit && folder && (
            <>
              <DuncitButton variant="outlined" startIcon={<EditIcon />} onClick={() => onEditFolder(folder)} data-testid="media-folder-edit">
                {t('marketing.mediaLibrary.folderEdit')}
              </DuncitButton>
              <DuncitButton
                variant="outlined"
                color="error"
                startIcon={<DeleteOutlinedIcon />}
                disabled={deleting}
                onClick={() => fireAndForget(destroy(folder), logs.portal.marketing, 'media-library', 'deleteMediaFolder')}
                data-testid="media-folder-delete"
              >
                {t('marketing.mediaLibrary.folderDelete')}
              </DuncitButton>
            </>
          )}
        </Stack>
      </Stack>
      <FolderChips folders={browse?.folders ?? []} onOpen={onOpen} />
    </Stack>
  );
}
