import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import MediaFolderForm, { blankMediaFolderValues, mediaFolderValuesOf, toCreateFolderInput, toUpdateFolderInput, type MediaFolderFormValues } from './media-folder-form';
import { CREATE_MEDIA_FOLDER, UPDATE_MEDIA_FOLDER, type MediaFolder } from './queries';

interface Props {
  open: boolean;
  /** The folder being changed; null makes a new one. */
  folder: MediaFolder | null;
  /** Where a new folder goes; null for the top of the library. */
  parentId: string | null;
  onClose: () => void;
  onSaved: (folder: MediaFolder) => void;
}

/** Make a Media Library folder — a library folder or a linked Google Drive folder — or rename or re-point one. */
export default function MediaFolderDialog({ open, folder, parentId, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [create, creating] = useMutation<{ createMediaFolder: MediaFolder }>(CREATE_MEDIA_FOLDER);
  const [update, updating] = useMutation<{ updateMediaFolder: MediaFolder }>(UPDATE_MEDIA_FOLDER);
  const busy = creating.loading || updating.loading;
  const error = creating.error ?? updating.error;

  const close = () => {
    creating.reset();
    updating.reset();
    onClose();
  };

  const save = async (values: MediaFolderFormValues) => {
    try {
      const saved = folder
        ? (await update({ variables: { id: folder.id, input: toUpdateFolderInput(values) } })).data?.updateMediaFolder
        : (await create({ variables: { input: toCreateFolderInput(values, parentId) } })).data?.createMediaFolder;
      if (!saved) return;
      notify(t(folder ? 'marketing.mediaLibrary.folderSaved' : 'marketing.mediaLibrary.folderCreated', { vars: { name: saved.name } }), 'success');
      onSaved(saved);
      close();
    } catch {
      // The mutation's error is shown in the dialog, where the person can fix the field and try again.
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : close} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{folder ? t('marketing.mediaLibrary.folderEditTitle') : t('marketing.mediaLibrary.folderAddTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && (
            <Alert severity="error" role="alert" data-testid="media-folder-error">
              {parseApiError(error)}
            </Alert>
          )}
          {open && (
            <MediaFolderForm
              key={folder?.id ?? 'new'}
              mode={folder ? 'edit' : 'add'}
              defaultValues={folder ? mediaFolderValuesOf(folder) : blankMediaFolderValues()}
              busy={busy}
              onSubmit={(values) => fireAndForget(save(values), logs.portal.marketing, 'media-library', 'saveMediaFolder')}
              onCancel={close}
            />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
