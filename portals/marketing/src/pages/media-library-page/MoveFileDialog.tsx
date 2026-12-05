import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import FolderTrail from './FolderTrail';
import { MOVE_MEDIA_ASSETS, type MediaAsset } from './queries';
import { useLibraryBrowse } from './useLibraryBrowse';

interface Props {
  /** The file to move; null keeps the dialog closed. */
  asset: MediaAsset | null;
  onClose: () => void;
  onMoved: () => void;
}

/** Closed until there is a file to move, so no folder is read for nothing. */
export default function MoveFileDialog({ asset, ...rest }: Readonly<Props>) {
  return asset ? <MoveFileDialogOpen asset={asset} {...rest} /> : null;
}

/**
 * File one Media Library file in another library folder, or at the top of the
 * library: step through the folders and press Move here. Drive folders are not
 * offered — they only show what is in Drive. Mount it keyed by the file, so
 * each file starts from the folder it is in.
 */
function MoveFileDialogOpen({ asset, onClose, onMoved }: Readonly<Omit<Props, 'asset'> & { asset: MediaAsset }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [target, setTarget] = useState<string | null>(asset.folder_id);
  const { browse, error } = useLibraryBrowse(target);
  const [move, moving] = useMutation<{ moveMediaAssets: number }>(MOVE_MEDIA_ASSETS);
  const folders = (browse?.folders ?? []).filter((folder) => folder.source === 'LIBRARY');

  const submit = async () => {
    try {
      await move({ variables: { input: { ids: [asset.id], folder_id: target } } });
      notify(t('marketing.mediaLibrary.moved', { vars: { name: asset.name } }), 'success');
      onMoved();
      onClose();
    } catch {
      // The mutation's error is shown in the dialog.
    }
  };

  return (
    <Dialog open onClose={moving.loading ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{t('marketing.mediaLibrary.moveTitle', { vars: { name: asset.name } })}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {(moving.error ?? error) && (
            <Alert severity="error" role="alert" data-testid="media-move-error">
              {parseApiError(moving.error ?? error)}
            </Alert>
          )}
          <FolderTrail path={browse?.path ?? []} onOpen={setTarget} />
          {folders.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="media-move-empty">
              {t('marketing.mediaLibrary.moveNoFolders')}
            </Typography>
          ) : (
            <List dense disablePadding aria-label={t('marketing.mediaLibrary.folders')}>
              {folders.map((folder) => (
                <ListItemButton key={folder.id} onClick={() => setTarget(folder.id)} data-testid={`media-move-folder-${folder.id}`}>
                  <ListItemIcon>
                    <FolderOutlinedIcon />
                  </ListItemIcon>
                  <ListItemText primary={folder.name} />
                </ListItemButton>
              ))}
            </List>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={moving.loading} data-testid="media-move-cancel">
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton
          variant="contained"
          loading={moving.loading}
          disabled={target === asset.folder_id}
          onClick={() => fireAndForget(submit(), logs.portal.marketing, 'media-library', 'moveMediaAsset')}
          data-testid="media-move-submit"
        >
          {t('marketing.mediaLibrary.moveHere')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
